const { query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const { validateCreateService } = require('../utils/servicesValidation');
const { uploadImage } = require('../utils/storage');

// Tenant id always comes from the verified JWT, never from the request body.
function salonId(req) {
  return req.user.salon_id;
}

const SERVICE_COLUMNS = `id, name, price, duration_minutes, description,
                          is_active, image_url`;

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
         (salon_id, name, price, duration_minutes, description, is_active, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${SERVICE_COLUMNS}`,
      [
        id, input.name, input.price, input.durationMinutes,
        input.description, input.isActive, imageUrl,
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

// DELETE /api/v1/services/:id — removes the service (staff links cascade).
async function remove(req, res) {
  const serviceId = Number(req.params.id);
  if (!Number.isInteger(serviceId) || serviceId <= 0) {
    throw new ApiError(400, 'Invalid service id.', { code: 'INVALID_SERVICE_ID' });
  }
  const { rowCount } = await query(
    'DELETE FROM services WHERE id = $1 AND salon_id = $2',
    [serviceId, salonId(req)]
  );
  if (!rowCount) {
    throw new ApiError(404, 'Service not found.', { code: 'SERVICE_NOT_FOUND' });
  }
  res.json({ message: 'Service deleted.' });
}

module.exports = { list, create, remove };