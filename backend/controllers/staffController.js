const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateCreateStaff,
  validateUpdateStaff,
} = require('../utils/staffValidation');
const { deleteImageByUrl, uploadImage } = require('../utils/storage');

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
         s.is_active, s.staff_type, s.shift,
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
    photoUrl = await uploadImage({
      folder: 'staff',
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
          dob, joining_date, is_active, staff_type, shift,
          working_days, commission_pct, product_commission_pct, sales_target,
          target_bonus, photo_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
               $13, $14, $15, $16, $17, $18)
       RETURNING id`,
      [
        id, input.name, input.employeeCode, input.countryCode, input.mobile,
        input.email, input.gender, input.dob, input.joiningDate,
        input.isActive, input.staffType,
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

// PATCH /api/v1/staff/:id — partial edit (multipart: fields + optional `photo`).
// `serviceIds` replaces the whole service assignment list. A new photo
// replaces the old one in R2; `removeImage=true` clears it.
async function update(req, res) {
  const staffId = Number(req.params.id);
  if (!Number.isInteger(staffId) || staffId <= 0) {
    throw new ApiError(400, 'Invalid staff id.', { code: 'INVALID_STAFF_ID' });
  }
  const id = salonId(req);
  const patch = validateUpdateStaff(req.body);

  const { rows: existingRows } = await query(
    'SELECT * FROM staff WHERE id = $1 AND salon_id = $2',
    [staffId, id],
  );
  const existing = existingRows[0];
  if (!existing) {
    throw new ApiError(404, 'Staff member not found.', { code: 'STAFF_NOT_FOUND' });
  }

  let newPhotoUrl = null;
  if (req.file) {
    newPhotoUrl = await uploadImage({
      folder: 'staff',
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
  if ('employeeCode' in patch) set('employee_code', patch.employeeCode);
  if ('countryCode' in patch) set('country_code', patch.countryCode);
  if ('mobile' in patch) set('phone', patch.mobile);
  if ('email' in patch) set('email', patch.email);
  if ('gender' in patch) set('gender', patch.gender);
  if ('dob' in patch) set('dob', patch.dob);
  if ('joiningDate' in patch) set('joining_date', patch.joiningDate);
  if ('isActive' in patch) set('is_active', patch.isActive);
  if ('staffType' in patch) set('staff_type', patch.staffType);
  if ('shift' in patch) set('shift', patch.shift);
  if ('workingDays' in patch) set('working_days', patch.workingDays);
  if ('commission' in patch) set('commission_pct', patch.commission);
  if ('productCommission' in patch) set('product_commission_pct', patch.productCommission);
  if ('target' in patch) set('sales_target', patch.target);
  if ('bonus' in patch) set('target_bonus', patch.bonus);
  if (req.file) set('photo_url', newPhotoUrl);

  const removeOldPhoto = !req.file && patch.removeImage && Boolean(existing.photo_url);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Every selected service must belong to this salon.
    if (patch.serviceIds?.length) {
      const { rows } = await client.query(
        'SELECT id FROM services WHERE salon_id = $1 AND id = ANY($2::bigint[])',
        [id, patch.serviceIds],
      );
      if (rows.length !== patch.serviceIds.length) {
        throw new ApiError(400, 'Some selected services are not available.', {
          code: 'VALIDATION_ERROR',
          fieldErrors: { services: 'Some selected services are not available.' },
        });
      }
    }

    if (sets.length) {
      values.push(staffId, id);
      await client.query(
        `UPDATE staff SET ${sets.join(', ')}
          WHERE id = $${values.length - 1} AND salon_id = $${values.length}`,
        values,
      );
    }
    if (patch.serviceIds) {
      await client.query('DELETE FROM staff_services WHERE staff_id = $1', [staffId]);
      for (const serviceId of patch.serviceIds) {
        await client.query(
          `INSERT INTO staff_services (staff_id, service_id)
           VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [staffId, serviceId],
        );
      }
    }
    if (removeOldPhoto) {
      await client.query('UPDATE staff SET photo_url = NULL WHERE id = $1', [staffId]);
    }
    await client.query('COMMIT');
    if (req.file || removeOldPhoto) await deleteImageByUrl(existing.photo_url);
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

  const { rows: fresh } = await query(
    `${STAFF_SELECT} WHERE s.id = $1 GROUP BY s.id`,
    [staffId],
  );
  res.json({ staff: serializeStaff(fresh[0]) });
}

module.exports = { list, create, update, remove };