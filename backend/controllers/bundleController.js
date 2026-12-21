const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateCreateBundle,
  validateUpdateBundle,
} = require('../utils/bundlesValidation');
const { deleteImageByUrl, uploadImage } = require('../utils/storage');

// Tenant id always comes from the verified JWT, never from the request body.
function salonId(req) {
  return req.user.salon_id;
}

// Flat join of bundles with their services; grouped in JS by serializeBundles.
// Duration and the individual total are derived from the items on read, so
// they can never drift out of sync with the service list.
const BUNDLE_JOIN_SQL = `
  SELECT b.id, b.name, b.price, b.description, b.is_active, b.image_url,
         s.id AS service_id, s.name AS service_name,
         s.price AS service_price, s.duration_minutes AS service_duration
    FROM service_bundles b
    LEFT JOIN service_bundle_items bi ON bi.bundle_id = b.id
    LEFT JOIN services s ON s.id = bi.service_id
   WHERE b.salon_id = $1`;

function serializeBundles(rows) {
  const byId = new Map();
  for (const row of rows) {
    let bundle = byId.get(row.id);
    if (!bundle) {
      bundle = {
        id: String(row.id),
        name: row.name,
        // pg returns NUMERIC as string; the API exposes plain numbers.
        price: Number(row.price),
        description: row.description,
        isActive: Boolean(row.is_active),
        imageUrl: row.image_url,
        services: [],
      };
      byId.set(row.id, bundle);
    }
    if (row.service_id != null) {
      bundle.services.push({
        id: String(row.service_id),
        name: row.service_name,
        price: Number(row.service_price),
        durationMinutes: row.service_duration,
      });
    }
  }
  return [...byId.values()];
}

/** Fetch one bundle (with its services) after a write. */
async function fetchBundle(salonId, bundleId) {
  const { rows } = await query(
    `${BUNDLE_JOIN_SQL} AND b.id = $2 ORDER BY s.name`,
    [salonId, bundleId],
  );
  return serializeBundles(rows)[0] ?? null;
}

/** Every id must belong to this salon, or the request is rejected. */
async function assertServicesExist(salonId, serviceIds) {
  const { rows } = await query(
    'SELECT id FROM services WHERE salon_id = $1 AND id = ANY($2::bigint[])',
    [salonId, serviceIds],
  );
  if (rows.length !== serviceIds.length) {
    throw new ApiError(400, 'Some selected services are no longer available.', {
      code: 'VALIDATION_ERROR',
      fieldErrors: {
        serviceIds: 'Some selected services are no longer available.',
      },
    });
  }
}

// GET /api/v1/bundles — the salon's bundle catalog (with included services).
async function list(req, res) {
  const { rows } = await query(`${BUNDLE_JOIN_SQL} ORDER BY b.name, s.name`, [
    salonId(req),
  ]);
  res.json({ bundles: serializeBundles(rows) });
}

// POST /api/v1/bundles — multipart/form-data: fields + `serviceIds` (JSON
// array) + optional `image`. The image goes to R2 first so a failed upload
// never creates a row.
async function create(req, res) {
  const input = validateCreateBundle(req.body);
  const id = salonId(req);
  await assertServicesExist(id, input.serviceIds);

  let imageUrl = null;
  if (req.file) {
    imageUrl = await uploadImage({
      folder: 'bundles',
      salonId: id,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
    });
  }

  const client = await pool.connect();
  let bundleId;
  try {
    await client.query('BEGIN');
    const inserted = await client.query(
      `INSERT INTO service_bundles
         (salon_id, name, price, description, is_active, image_url)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [id, input.name, input.price, input.description, input.isActive, imageUrl],
    );
    bundleId = inserted.rows[0].id;
    await client.query(
      `INSERT INTO service_bundle_items (bundle_id, service_id)
       SELECT $1, s.id FROM unnest($2::bigint[]) AS s(id)`,
      [bundleId, input.serviceIds],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      throw new ApiError(409, 'A bundle with this name already exists.', {
        code: 'BUNDLE_NAME_IN_USE',
        fieldErrors: { name: 'A bundle with this name already exists.' },
      });
    }
    throw err;
  } finally {
    client.release();
  }

  const bundle = await fetchBundle(id, bundleId);
  res.status(201).json({ bundle });
}

// PATCH /api/v1/bundles/:id — partial edit (multipart: fields + optional
// `image` + optional `serviceIds`). `serviceIds` replaces the whole service
// list. A new image replaces the old one in R2; `removeImage=true` clears it.
async function update(req, res) {
  const bundleId = Number(req.params.id);
  if (!Number.isInteger(bundleId) || bundleId <= 0) {
    throw new ApiError(400, 'Invalid bundle id.', { code: 'INVALID_BUNDLE_ID' });
  }
  const id = salonId(req);
  const patch = validateUpdateBundle(req.body);

  const { rows: existingRows } = await query(
    'SELECT * FROM service_bundles WHERE id = $1 AND salon_id = $2',
    [bundleId, id],
  );
  const existing = existingRows[0];
  if (!existing) {
    throw new ApiError(404, 'Bundle not found.', { code: 'BUNDLE_NOT_FOUND' });
  }

  if (patch.serviceIds) await assertServicesExist(id, patch.serviceIds);

  let newImageUrl = null;
  if (req.file) {
    newImageUrl = await uploadImage({
      folder: 'bundles',
      salonId: id,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
    });
  }

  const sets = [];
  const values = [];
  const set = (column, value) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };

  if ('name' in patch) set('name', patch.name);
  if ('price' in patch) set('price', patch.price);
  if ('description' in patch) set('description', patch.description);
  if ('isActive' in patch) set('is_active', patch.isActive);
  if (req.file) set('image_url', newImageUrl);

  const removeOldImage =
    !req.file && patch.removeImage && Boolean(existing.image_url);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (sets.length) {
      values.push(bundleId, id);
      await client.query(
        `UPDATE service_bundles SET ${sets.join(', ')}
          WHERE id = $${values.length - 1} AND salon_id = $${values.length}`,
        values,
      );
    }
    if (patch.serviceIds) {
      await client.query(
        'DELETE FROM service_bundle_items WHERE bundle_id = $1',
        [bundleId],
      );
      await client.query(
        `INSERT INTO service_bundle_items (bundle_id, service_id)
         SELECT $1, s.id FROM unnest($2::bigint[]) AS s(id)`,
        [bundleId, patch.serviceIds],
      );
    }
    if (removeOldImage) {
      await client.query(
        'UPDATE service_bundles SET image_url = NULL WHERE id = $1',
        [bundleId],
      );
    }
    await client.query('COMMIT');
    // Best effort once the row is safely updated.
    if (req.file || removeOldImage) await deleteImageByUrl(existing.image_url);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      throw new ApiError(409, 'A bundle with this name already exists.', {
        code: 'BUNDLE_NAME_IN_USE',
        fieldErrors: { name: 'A bundle with this name already exists.' },
      });
    }
    throw err;
  } finally {
    client.release();
  }

  const bundle = await fetchBundle(id, bundleId);
  res.json({ bundle });
}

// DELETE /api/v1/bundles/:id — removes the bundle (items cascade) and its R2 photo.
async function remove(req, res) {
  const bundleId = Number(req.params.id);
  if (!Number.isInteger(bundleId) || bundleId <= 0) {
    throw new ApiError(400, 'Invalid bundle id.', { code: 'INVALID_BUNDLE_ID' });
  }
  const id = salonId(req);
  const { rows } = await query(
    'SELECT image_url FROM service_bundles WHERE id = $1 AND salon_id = $2',
    [bundleId, id],
  );
  if (!rows[0]) {
    throw new ApiError(404, 'Bundle not found.', { code: 'BUNDLE_NOT_FOUND' });
  }
  await query('DELETE FROM service_bundles WHERE id = $1 AND salon_id = $2', [
    bundleId,
    id,
  ]);
  await deleteImageByUrl(rows[0].image_url);
  res.json({ message: 'Bundle deleted.' });
}

module.exports = { list, create, update, remove };