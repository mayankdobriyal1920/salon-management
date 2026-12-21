const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const { validateCreateStaff } = require('../utils/staffValidation');
const { uploadStaffPhoto } = require('../utils/storage');

// Tenant id always comes from the verified JWT, never from the request body.
function salonId(req) {
  return req.user.salon_id;
}

// Dates are rendered as plain YYYY-MM-DD strings so the frontend never has to
// worry about timezone shifts on DATE columns.
const STAFF_SELECT = `
  SELECT s.id, s.name, s.employee_code, s.country_code, s.phone, s.email,
         s.gender,
         to_char(s.dob, 'YYYY-MM-DD') AS dob,
         to_char(s.joining_date, 'YYYY-MM-DD') AS joining_date,
         s.is_active, s.staff_type, s.role, s.permissions, s.shift,
         s.working_days, s.commission_pct, s.product_commission_pct,
         s.sales_target, s.target_bonus, s.photo_url,
         COALESCE(
           json_agg(
             json_build_object('id', svc.id, 'name', svc.name)
             ORDER BY svc.name
           ) FILTER (WHERE svc.id IS NOT NULL),
           '[]'::json
         ) AS services
    FROM staff s
    LEFT JOIN staff_services ss ON ss.staff_id = s.id
    LEFT JOIN services svc ON svc.id = ss.service_id`;

function serializeStaff(row) {
  return {
    id: String(row.id),
    name: row.name,
    employeeCode: row.employee_code,
    countryCode: row.country_code,
    phone: row.phone,
    email: row.email,
    gender: row.gender,
    dob: row.dob,
    joiningDate: row.joining_date,
    isActive: Boolean(row.is_active),
    staffType: row.staff_type,
    role: row.role,
    permissions: row.permissions,
    shift: row.shift,
    workingDays: row.working_days,
    // pg returns NUMERIC as string; the API exposes plain numbers.
    commission: Number(row.commission_pct),
    productCommission: Number(row.product_commission_pct),
    salesTarget: Number(row.sales_target),
    targetBonus: Number(row.target_bonus),
    photoUrl: row.photo_url,
    services: row.services,
  };
}

// GET /api/v1/staff — the salon's staff list with assigned services.
async function list(req, res) {
  const { rows } = await query(
    `${STAFF_SELECT}
     WHERE s.salon_id = $1
     GROUP BY s.id
     ORDER BY s.name`,
    [salonId(req)]
  );
  res.json({ staff: rows.map(serializeStaff) });
}

// POST /api/v1/staff — multipart/form-data: scalar fields + optional `photo`
// file. The photo is uploaded to R2 first so a failed upload never leaves a
// half-created staff row behind.
async function create(req, res) {
  const input = validateCreateStaff(req.body);
  const id = salonId(req);

  let photoUrl = null;
  if (req.file) {
    photoUrl = await uploadStaffPhoto({
      salonId: id,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Every selected service must belong to this salon.
    if (input.serviceIds.length) {
      const { rows } = await client.query(
        'SELECT id FROM services WHERE salon_id = $1 AND id = ANY($2::bigint[])',
        [id, input.serviceIds]
      );
      if (rows.length !== input.serviceIds.length) {
        throw new ApiError(400, 'Some selected services are not available.', {
          code: 'VALIDATION_ERROR',
          fieldErrors: { services: 'Some selected services are not available.' },
        });
      }
    }

    const { rows } = await client.query(
      `INSERT INTO staff
         (salon_id, name, employee_code, country_code, phone, email, gender,
          dob, joining_date, is_active, staff_type, role, permissions, shift,
          working_days, commission_pct, product_commission_pct, sales_target,
          target_bonus, photo_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
               $15, $16, $17, $18, $19, $20)
       RETURNING id`,
      [
        id, input.name, input.employeeCode, input.countryCode, input.mobile,
        input.email, input.gender, input.dob, input.joiningDate,
        input.isActive, input.staffType, input.role, input.permissions,
        input.shift, input.workingDays, input.commission,
        input.productCommission, input.target, input.bonus, photoUrl,
      ]
    );
    const staffId = rows[0].id;

    for (const serviceId of input.serviceIds) {
      await client.query(
        `INSERT INTO staff_services (staff_id, service_id)
         VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [staffId, serviceId]
      );
    }
    await client.query('COMMIT');

    const { rows: fresh } = await client.query(
      `${STAFF_SELECT} WHERE s.id = $1 GROUP BY s.id`,
      [staffId]
    );
    res.status(201).json({ staff: serializeStaff(fresh[0]) });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      throw new ApiError(409, 'This employee ID is already in use.', {
        code: 'EMPLOYEE_CODE_IN_USE',
        fieldErrors: { employeeCode: 'This employee ID is already in use.' },
      });
    }
    throw err;
  } finally {
    client.release();
  }
}

// DELETE /api/v1/staff/:id — removes the staff member (and its service links).
async function remove(req, res) {
  const staffId = Number(req.params.id);
  if (!Number.isInteger(staffId) || staffId <= 0) {
    throw new ApiError(400, 'Invalid staff id.', { code: 'INVALID_STAFF_ID' });
  }
  const { rowCount } = await query(
    'DELETE FROM staff WHERE id = $1 AND salon_id = $2',
    [staffId, salonId(req)]
  );
  if (!rowCount) {
    throw new ApiError(404, 'Staff member not found.', { code: 'STAFF_NOT_FOUND' });
  }
  res.json({ message: 'Staff member removed.' });
}

module.exports = { list, create, remove };