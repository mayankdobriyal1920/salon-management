const { query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateCreateService,
  validateUpdateService,
  CATEGORY_PRICE_KEYS,
} = require('../utils/servicesValidation');
const { deleteImageByUrl, uploadImage } = require('../utils/storage');

// Tenant id always comes from the verified JWT, never from the request body.
function salonId(req) {
  return req.user.salon_id;
}

const SERVICE_COLUMNS = `id, name, price, duration_minutes, description,
                          is_active, image_url, category_prices`;

/** Only known categories with valid, non-negative numbers survive. */
function serializeCategoryPrices(value) {
  const out = {};
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of CATEGORY_PRICE_KEYS) {
      const raw = value[key];
      if (raw === undefined || raw === null || raw === '') continue;
      const num = Number(raw);
      if (Number.isFinite(num) && num >= 0) out[key] = num;
    }
  }
  return out;
}

function serializeService(row) {
  return {
    id: String(row.id),
    name: row.name,
    // pg returns NUMERIC as string; the API exposes plain numbers.
    price: Number(row.price),
    durationMinutes: row.duration_minutes,
    description: row.description,
    isActive: Boolean(row.is_active),
    imageUrl: row.image_url,
    // Optional Women/Men/Child prices; {} when the service has none.
    categoryPrices: serializeCategoryPrices(row.category_prices),
  };
}

// GET /api/v1/services — the salon's service catalog.
async function list(req, res) {
  const { rows } = await query(
    `SELECT ${SERVICE_COLUMNS} FROM services WHERE salon_id = $1 ORDER BY name`,
    [salonId(req)]
  );
  res.json({ services: rows.map(serializeService) });
}

// POST /api/v1/services — multipart/form-data: fields + optional `image`.
// The image goes to R2 first so a failed upload never creates a row.
async function create(req, res) {
  const input = validateCreateService(req.body);
  const id = salonId(req);

  let imageUrl = null;
  if (req.file) {
    imageUrl = await uploadImage({
      folder: 'services',
      salonId: id,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
    });
  }

  try {
    const { rows } = await query(
      `INSERT INTO services
         (salon_id, name, price, duration_minutes, description, is_active,
          image_url, category_prices)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING ${SERVICE_COLUMNS}`,
      [
        id, input.name, input.price, input.durationMinutes,
        input.description, input.isActive, imageUrl, input.categoryPrices,
      ]
    );
    res.status(201).json({ service: serializeService(rows[0]) });
  } catch (err) {
    if (err.code === '23505') {
      throw new ApiError(409, 'A service with this name already exists.', {
        code: 'SERVICE_NAME_IN_USE',
        fieldErrors: { name: 'A service with this name already exists.' },
      });
    }
    throw err;
  }
}

// PATCH /api/v1/services/:id — partial edit (multipart: fields + optional
// `image`). A new image replaces the old one in R2; `removeImage=true`
// clears it. Absent fields keep their current values.
async function update(req, res) {
  const serviceId = Number(req.params.id);
  if (!Number.isInteger(serviceId) || serviceId <= 0) {
    throw new ApiError(400, 'Invalid service id.', { code: 'INVALID_SERVICE_ID' });
  }
  const id = salonId(req);
  const patch = validateUpdateService(req.body);

  const { rows: existingRows } = await query(
    'SELECT * FROM services WHERE id = $1 AND salon_id = $2',
    [serviceId, id]
  );
  const existing = existingRows[0];
  if (!existing) {
    throw new ApiError(404, 'Service not found.', { code: 'SERVICE_NOT_FOUND' });
  }

  const sets = [];
  const values = [];
  const set = (column, value) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };

  if ('name' in patch) set('name', patch.name);
  if ('price' in patch) set('price', patch.price);
  if ('durationMinutes' in patch) set('duration_minutes', patch.durationMinutes);
  if ('description' in patch) set('description', patch.description);
  if ('isActive' in patch) set('is_active', patch.isActive);
  if ('categoryPrices' in patch) set('category_prices', patch.categoryPrices);

  let imageChanged = false;
  if (req.file) {
    const url = await uploadImage({
      folder: 'services',
      salonId: id,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
    });
    set('image_url', url);
    imageChanged = true;
  } else if (patch.removeImage && existing.image_url) {
    set('image_url', null);
    imageChanged = true;
  }

  if (!sets.length) {
    return res.json({ service: serializeService(existing) });
  }

  values.push(serviceId, id);
  try {
    const { rows } = await query(
      `UPDATE services SET ${sets.join(', ')}
        WHERE id = $${values.length - 1} AND salon_id = $${values.length}
        RETURNING ${SERVICE_COLUMNS}`,
      values
    );
    if (imageChanged) await deleteImageByUrl(existing.image_url);
    res.json({ service: serializeService(rows[0]) });
  } catch (err) {
    if (err.code === '23505') {
      throw new ApiError(409, 'A service with this name already exists.', {
        code: 'SERVICE_NAME_IN_USE',
        fieldErrors: { name: 'A service with this name already exists.' },
      });
    }
    throw err;
  }
}

// DELETE /api/v1/services/:id — removes the service (staff links cascade).
async function remove(req, res) {
  const serviceId = Number(req.params.id);
  if (!Number.isInteger(serviceId) || serviceId <= 0) {
    throw new ApiError(400, 'Invalid service id.', { code: 'INVALID_SERVICE_ID' });
  }
  const id = salonId(req);
  const { rows } = await query(
    `SELECT image_url FROM services WHERE id = $1 AND salon_id = $2`,
    [serviceId, id]
  );
  if (!rows[0]) {
    throw new ApiError(404, 'Service not found.', { code: 'SERVICE_NOT_FOUND' });
  }
  await query('DELETE FROM services WHERE id = $1 AND salon_id = $2', [
    serviceId,
    id,
  ]);
  await deleteImageByUrl(rows[0].image_url);
  res.json({ message: 'Service deleted.' });
}

module.exports = { list, create, update, remove };