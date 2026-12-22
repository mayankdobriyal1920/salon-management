const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateCreatePackage,
  validateUpdatePackage,
} = require('../utils/packagesValidation');
const { deleteImageByUrl, uploadImage } = require('../utils/storage');

// Packages group EXISTING salon services at a discounted price with a
// validity window. The regular price is always derived from the catalog.

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);

const isoTime = (value) => (value instanceof Date ? value.toISOString() : String(value ?? ''));

const PACKAGE_JOIN_SQL = `
  SELECT p.id, p.name, p.package_code, p.description, p.category,
         p.regular_price, p.price, p.validity_months, p.status, p.image_url,
         p.created_at,
         s.id AS service_id, s.name AS service_name, s.price AS service_price,
         s.duration_minutes, pi.sessions
    FROM packages p
    LEFT JOIN package_items pi ON pi.package_id = p.id
    LEFT JOIN services s ON s.id = pi.service_id`;

function serializePackages(rows) {
  const byId = new Map();
  for (const row of rows) {
    let pkg = byId.get(row.id);
    if (!pkg) {
      pkg = {
        id: String(row.id),
        name: row.name,
        packageCode: row.package_code,
        description: row.description,
        category: row.category,
        regularPrice: num(row.regular_price),
        price: num(row.price),
        validityMonths: row.validity_months,
        status: row.status,
        imageUrl: row.image_url,
        createdAt: isoTime(row.created_at),
        items: [],
      };
      byId.set(row.id, pkg);
    }
    if (row.service_id != null) {
      pkg.items.push({
        serviceId: String(row.service_id),
        name: row.service_name,
        price: num(row.service_price),
        durationMinutes: row.duration_minutes,
        sessions: row.sessions,
      });
    }
  }
  return [...byId.values()];
}

/** Fetch one package (with its services) after a write. */
async function fetchPackage(salon, packageId) {
  const { rows } = await query(
    `${PACKAGE_JOIN_SQL} WHERE p.salon_id = $1 AND p.id = $2 ORDER BY s.name`,
    [salon, packageId],
  );
  return serializePackages(rows)[0] ?? null;
}

/** Every service id must belong to this salon; returns the catalog prices. */
async function servicesFor(salon, items) {
  const ids = items.map((item) => item.serviceId);
  const { rows } = await query(
    'SELECT id, price FROM services WHERE salon_id = $1 AND id = ANY($2::bigint[])',
    [salon, ids],
  );
  if (rows.length !== new Set(ids).size) {
    throw new ApiError(400, 'Some selected services are no longer available.', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { items: 'Some selected services are no longer available.' },
    });
  }
  const priceById = new Map(rows.map((row) => [String(row.id), num(row.price)]));
  // Regular price is derived from the live catalog, never trusted from the client.
  const regularPrice = items.reduce(
    (sum, item) => sum + (priceById.get(String(item.serviceId)) ?? 0) * item.sessions,
    0,
  );
  return regularPrice;
}

async function insertItems(client, packageId, items) {
  await client.query(
    `INSERT INTO package_items (package_id, service_id, sessions)
     SELECT $1, i."serviceId", i."sessions"
       FROM jsonb_to_recordset($2::jsonb) AS i("serviceId" bigint, "sessions" integer)`,
    [packageId, JSON.stringify(items)],
  );
}

/** GET /api/v1/packages — every package with its included services. */
async function list(req, res) {
  const { rows } = await query(
    `${PACKAGE_JOIN_SQL} WHERE p.salon_id = $1 ORDER BY p.status, p.name`,
    [salonId(req)],
  );
  res.json({ packages: serializePackages(rows) });
}

// POST /api/v1/packages — multipart: name, packageCode, category, description,
// price, validityMonths, status, items (JSON) + optional `image` (R2).
async function create(req, res) {
  const input = validateCreatePackage(req.body);
  const salon = salonId(req);
  const regularPrice = await servicesFor(salon, input.items);
  if (input.price > regularPrice) {
    throw new ApiError(400, 'Package price cannot exceed the regular price.', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { price: `Package price (₹${input.price}) exceeds the regular price (₹${regularPrice}).` },
    });
  }

  let imageUrl = null;
  if (req.file) {
    imageUrl = await uploadImage({
      folder: 'packages',
      salonId: salon,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
    });
  }

  const client = await pool.connect();
  let packageId;
  try {
    await client.query('BEGIN');
    const inserted = await client.query(
      `INSERT INTO packages
         (salon_id, name, package_code, description, category,
          regular_price, price, validity_months, status, image_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING id`,
      [salon, input.name, input.packageCode, input.description, input.category,
        regularPrice, input.price, input.validityMonths, input.status, imageUrl],
    );
    packageId = inserted.rows[0].id;
    await insertItems(client, packageId, input.items);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      const byName = err.constraint === 'packages_salon_name_key';
      const message = byName
        ? 'A package with this name already exists.'
        : 'A package with this code already exists.';
      throw new ApiError(409, message, {
        code: byName ? 'PACKAGE_NAME_IN_USE' : 'PACKAGE_CODE_IN_USE',
        fieldErrors: byName ? { name: message } : { packageCode: message },
      });
    }
    throw err;
  } finally {
    client.release();
  }

  const pkg = await fetchPackage(salon, packageId);
  res.status(201).json({ package: pkg });
}

// PATCH /api/v1/packages/:id — partial edit. `items` replaces the whole
// service list. A new image replaces the old one in R2; `removeImage=true`
// clears it. The regular price is re-derived whenever items change.
async function update(req, res) {
  const packageId = Number(req.params.id);
  if (!Number.isInteger(packageId) || packageId <= 0) {
    throw new ApiError(400, 'Invalid package id.', { code: 'INVALID_PACKAGE_ID' });
  }
  const salon = salonId(req);
  const patch = validateUpdatePackage(req.body);

  const { rows: existingRows } = await query(
    'SELECT id, image_url FROM packages WHERE id = $1 AND salon_id = $2',
    [packageId, salon],
  );
  const existing = existingRows[0];
  if (!existing) {
    throw new ApiError(404, 'Package not found.', { code: 'PACKAGE_NOT_FOUND' });
  }

  let regularPrice = null;
  if (patch.items) {
    regularPrice = await servicesFor(salon, patch.items);
  }

  let newImageUrl;
  if (req.file) {
    newImageUrl = await uploadImage({
      folder: 'packages',
      salonId: salon,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const sets = [];
    const params = [packageId, salon];
    const assign = (column, value) => {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    };

    if (patch.name !== undefined) assign('name', patch.name);
    if (patch.packageCode !== undefined) assign('package_code', patch.packageCode);
    if (patch.category !== undefined) assign('category', patch.category);
    if (patch.description !== undefined) assign('description', patch.description);
    if (patch.price !== undefined) assign('price', patch.price);
    if (patch.validityMonths !== undefined) assign('validity_months', patch.validityMonths);
    if (patch.status !== undefined) assign('status', patch.status);
    if (regularPrice !== null) assign('regular_price', regularPrice);

    if (newImageUrl) {
      assign('image_url', newImageUrl);
      if (existing.image_url) await deleteImageByUrl(existing.image_url).catch(() => {});
    } else if (patch.removeImage) {
      assign('image_url', null);
      if (existing.image_url) await deleteImageByUrl(existing.image_url).catch(() => {});
    }

    if (sets.length) {
      await client.query(
        `UPDATE packages SET ${sets.join(', ')}, updated_at = now()
          WHERE id = $1 AND salon_id = $2`,
        params,
      );
    }

    if (patch.items) {
      await client.query('DELETE FROM package_items WHERE package_id = $1', [packageId]);
      await insertItems(client, packageId, patch.items);
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      const byName = err.constraint === 'packages_salon_name_key';
      const message = byName
        ? 'A package with this name already exists.'
        : 'A package with this code already exists.';
      throw new ApiError(409, message, {
        code: byName ? 'PACKAGE_NAME_IN_USE' : 'PACKAGE_CODE_IN_USE',
        fieldErrors: byName ? { name: message } : { packageCode: message },
      });
    }
    throw err;
  } finally {
    client.release();
  }

  const pkg = await fetchPackage(salon, packageId);
  res.json({ package: pkg });
}

/** DELETE /api/v1/packages/:id */
async function remove(req, res) {
  const packageId = Number(req.params.id);
  if (!Number.isInteger(packageId) || packageId <= 0) {
    throw new ApiError(400, 'Invalid package id.', { code: 'INVALID_PACKAGE_ID' });
  }
  const salon = salonId(req);
  const { rows: existing } = await query(
    'SELECT image_url FROM packages WHERE id = $1 AND salon_id = $2',
    [packageId, salon],
  );
  if (!existing[0]) {
    throw new ApiError(404, 'Package not found.', { code: 'PACKAGE_NOT_FOUND' });
  }
  await query('DELETE FROM packages WHERE id = $1 AND salon_id = $2', [packageId, salon]);
  if (existing[0].image_url) await deleteImageByUrl(existing[0].image_url).catch(() => {});
  res.json({ message: 'Package deleted.' });
}

module.exports = { list, create, update, remove };