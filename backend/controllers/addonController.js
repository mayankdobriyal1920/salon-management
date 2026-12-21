const { query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateCreateAddon,
  validateUpdateAddon,
} = require('../utils/addonsValidation');
const { deleteImageByUrl, uploadImage } = require('../utils/storage');

// Tenant id always comes from the verified JWT, never from the request body.
function salonId(req) {
  return req.user.salon_id;
}

const ADDON_COLUMNS = `id, name, price, duration_minutes, description,
                          category, is_active, image_url`;

function serializeAddon(row) {
  return {
    id: String(row.id),
    name: row.name,
    // pg returns NUMERIC as string; the API exposes plain numbers.
    price: Number(row.price),
    durationMinutes: row.duration_minutes,
    description: row.description,
    category: row.category,
    isActive: Boolean(row.is_active),
    imageUrl: row.image_url,
  };
}

// GET /api/v1/addons — the salon's add-on catalog.
async function list(req, res) {
  const { rows } = await query(
    `SELECT ${ADDON_COLUMNS} FROM service_addons WHERE salon_id = $1 ORDER BY name`,
    [salonId(req)]
  );
  res.json({ addons: rows.map(serializeAddon) });
}

// POST /api/v1/addons — multipart/form-data: fields + optional `image`.
// The image goes to R2 first so a failed upload never creates a row.
async function create(req, res) {
  const input = validateCreateAddon(req.body);
  const id = salonId(req);

  let imageUrl = null;
  if (req.file) {
    imageUrl = await uploadImage({
      folder: 'addons',
      salonId: id,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
    });
  }

  try {
    const { rows } = await query(
      `INSERT INTO service_addons
         (salon_id, name, price, duration_minutes, description, category,
          is_active, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING ${ADDON_COLUMNS}`,
      [
        id, input.name, input.price, input.durationMinutes,
        input.description, input.category, input.isActive, imageUrl,
      ]
    );
    res.status(201).json({ addon: serializeAddon(rows[0]) });
  } catch (err) {
    if (err.code === '23505') {
      throw new ApiError(409, 'An add-on with this name already exists.', {
        code: 'ADDON_NAME_IN_USE',
        fieldErrors: { name: 'An add-on with this name already exists.' },
      });
    }
    throw err;
  }
}

// PATCH /api/v1/addons/:id — partial edit (multipart: fields + optional
// `image`). A new image replaces the old one in R2; `removeImage=true`
// clears it. Absent fields keep their current values.
async function update(req, res) {
  const addonId = Number(req.params.id);
  if (!Number.isInteger(addonId) || addonId <= 0) {
    throw new ApiError(400, 'Invalid add-on id.', { code: 'INVALID_ADDON_ID' });
  }
  const id = salonId(req);
  const patch = validateUpdateAddon(req.body);

  const { rows: existingRows } = await query(
    'SELECT * FROM service_addons WHERE id = $1 AND salon_id = $2',
    [addonId, id]
  );
  const existing = existingRows[0];
  if (!existing) {
    throw new ApiError(404, 'Add-on not found.', { code: 'ADDON_NOT_FOUND' });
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
  if ('category' in patch) set('category', patch.category);
  if ('isActive' in patch) set('is_active', patch.isActive);

  let imageChanged = false;
  if (req.file) {
    const url = await uploadImage({
      folder: 'addons',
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
    return res.json({ addon: serializeAddon(existing) });
  }

  values.push(addonId, id);
  try {
    const { rows } = await query(
      `UPDATE service_addons SET ${sets.join(', ')}
        WHERE id = $${values.length - 1} AND salon_id = $${values.length}
        RETURNING ${ADDON_COLUMNS}`,
      values
    );
    if (imageChanged) await deleteImageByUrl(existing.image_url);
    res.json({ addon: serializeAddon(rows[0]) });
  } catch (err) {
    if (err.code === '23505') {
      throw new ApiError(409, 'An add-on with this name already exists.', {
        code: 'ADDON_NAME_IN_USE',
        fieldErrors: { name: 'An add-on with this name already exists.' },
      });
    }
    throw err;
  }
}

// DELETE /api/v1/addons/:id — removes the add-on and its R2 photo.
async function remove(req, res) {
  const addonId = Number(req.params.id);
  if (!Number.isInteger(addonId) || addonId <= 0) {
    throw new ApiError(400, 'Invalid add-on id.', { code: 'INVALID_ADDON_ID' });
  }
  const id = salonId(req);
  const { rows } = await query(
    'SELECT image_url FROM service_addons WHERE id = $1 AND salon_id = $2',
    [addonId, id]
  );
  if (!rows[0]) {
    throw new ApiError(404, 'Add-on not found.', { code: 'ADDON_NOT_FOUND' });
  }
  await query('DELETE FROM service_addons WHERE id = $1 AND salon_id = $2', [
    addonId,
    id,
  ]);
  await deleteImageByUrl(rows[0].image_url);
  res.json({ message: 'Add-on deleted.' });
}

module.exports = { list, create, update, remove };