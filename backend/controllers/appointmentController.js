const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateCustomer,
  validateAppointment,
} = require('../utils/appointmentValidation');

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);

/** Find or create a customer (app_user) by phone for this salon. */
async function upsertCustomer(id, customer) {
  const { rows } = await query(
    `INSERT INTO app_users (salon_id, name, phone, email, gender, dob)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (salon_id, phone) DO UPDATE SET
       name = EXCLUDED.name,
       email = COALESCE(EXCLUDED.email, app_users.email),
       gender = COALESCE(EXCLUDED.gender, app_users.gender),
       dob = COALESCE(EXCLUDED.dob, app_users.dob),
       updated_at = now()
     RETURNING id`,
    [id, customer.name, customer.phone, customer.email, customer.gender, customer.dob],
  );
  return String(rows[0].id);
}

/** Price of one service for a customer type (category price, else base). */
async function priceForService(id, serviceId, customerType) {
  const { rows } = await query(
    'SELECT name, price, category_prices FROM services WHERE id = $1 AND salon_id = $2',
    [serviceId, id],
  );
  if (!rows[0]) {
    throw new ApiError(400, 'Some selected services are no longer available.', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { services: 'Some selected services are no longer available.' },
    });
  }
  const service = rows[0];
  const categoryPrice = service.category_prices?.[customerType];
  const unit = Number.isFinite(categoryPrice) && categoryPrice >= 0
    ? num(categoryPrice)
    : num(service.price);
  return { name: service.name, unit };
}

const APPOINTMENT_SELECT = `
  SELECT a.id, a.appointment_date, to_char(a.start_time, 'HH24:MI') AS start_time,
         a.duration_minutes, a.customer_type, a.status, a.total_price, a.notes,
         a.customer_id, u.name AS customer_name, u.phone AS customer_phone,
         u.email AS customer_email, a.staff_id, s.name AS staff_name,
         a.resource_id, r.name AS resource_name
    FROM appointments a
    LEFT JOIN app_users u ON u.id = a.customer_id
    LEFT JOIN staff s ON s.id = a.staff_id
    LEFT JOIN resources r ON r.id = a.resource_id`;

async function servicesFor(appointmentId) {
  const { rows } = await query(
    `SELECT service_id, service_name, price, quantity
       FROM appointment_services WHERE appointment_id = $1 ORDER BY id`,
    [appointmentId],
  );
  return rows.map((row) => ({
    serviceId: row.service_id == null ? null : String(row.service_id),
    name: row.service_name,
    price: num(row.price),
    quantity: row.quantity,
  }));
}

async function serializeAppointment(row) {
  return {
    id: String(row.id),
    date: row.appointment_date instanceof Date
      ? row.appointment_date.toISOString().slice(0, 10)
      : String(row.appointment_date).slice(0, 10),
    startTime: row.start_time,
    durationMinutes: row.duration_minutes,
    customerType: row.customer_type,
    status: row.status,
    totalPrice: num(row.total_price),
    notes: row.notes,
    customerId: row.customer_id == null ? null : String(row.customer_id),
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerEmail: row.customer_email,
    staffId: row.staff_id == null ? null : String(row.staff_id),
    staffName: row.staff_name,
    resourceId: row.resource_id == null ? null : String(row.resource_id),
    resourceName: row.resource_name,
    services: await servicesFor(row.id),
  };
}

/** GET /api/v1/customers?phone= — look a customer up by phone. */
async function lookupCustomer(req, res) {
  const raw = typeof req.query.phone === 'string' ? req.query.phone.trim() : '';
  if (!raw) {
    throw new ApiError(400, 'Phone number is required.', {
      code: 'PHONE_REQUIRED',
      fieldErrors: { phone: 'Phone number is required.' },
    });
  }
  const id = salonId(req);
  const { rows } = await query(
    `SELECT id, name, phone, email, gender, to_char(dob, 'YYYY-MM-DD') AS dob
       FROM app_users WHERE salon_id = $1 AND phone = $2`,
    [id, raw.replace(/\D/g, '').length ? `+${raw.replace(/\D/g, '')}` : raw],
  );
  // Also try the raw form (with or without +).
  let row = rows[0];
  if (!row) {
    const alt = await query(
      'SELECT id, name, phone, email, gender, to_char(dob, \'YYYY-MM-DD\') AS dob FROM app_users WHERE salon_id = $1 AND phone = $2',
      [id, raw],
    );
    row = alt.rows[0];
  }
  res.json({
    customer: row ? {
      id: String(row.id), name: row.name, phone: row.phone,
      email: row.email, gender: row.gender, dob: row.dob,
    } : null,
  });
}

/** GET /api/v1/appointments?date=YYYY-MM-DD — a day's appointments. */
async function list(req, res) {
  const id = salonId(req);
  const day = typeof req.query.date === 'string' ? req.query.date.trim() : '';
  const { rows } = await query(
    `${APPOINTMENT_SELECT}
      WHERE a.salon_id = $1 AND ($2 = '' OR a.appointment_date = $2::date)
      ORDER BY a.start_time, a.id`,
    [id, /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : ''],
  );
  res.json({ appointments: await Promise.all(rows.map(serializeAppointment)) });
}

/** Convert "HH:MM" to minutes since midnight. */
function timeToMinutes(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

/** Check that no existing appointment overlaps the requested slot for the same
 *  staff member or resource on the same day. Returns the conflicting
 *  appointment or null. */
async function checkSlotConflict(
  client,
  salonId,
  date,
  startTime,
  durationMinutes,
  staffId,
  resourceId,
  excludeId = null,
) {
  const startMin = timeToMinutes(startTime);
  const endMin = startMin + durationMinutes;

  const { rows } = await client.query(
    `SELECT id, start_time, duration_minutes, staff_id, resource_id
       FROM appointments
      WHERE salon_id = $1 AND appointment_date = $2::date
        AND status NOT IN ('cancelled', 'no-show')
        ${excludeId ? 'AND id <> $3' : ''}`,
    excludeId ? [salonId, date, excludeId] : [salonId, date],
  );

  for (const row of rows) {
    const existingStart = timeToMinutes(row.start_time);
    const existingEnd = existingStart + row.duration_minutes;

    // Overlap if new starts before existing ends AND new ends after existing starts.
    if (startMin < existingEnd && endMin > existingStart) {
      const conflictStaff = staffId !== null && Number(row.staff_id) === staffId;
      const conflictResource = resourceId !== null && Number(row.resource_id) === resourceId;
      if (conflictStaff || conflictResource) {
        return row;
      }
    }
  }
  return null;
}

/** POST /api/v1/appointments — create (upserts the customer by phone). */
async function create(req, res) {
  const input = validateAppointment(req.body);
  const id = salonId(req);

  // Validate staff / resource belong to this salon.
  if (input.staffId) {
    const { rows } = await query('SELECT 1 FROM staff WHERE id = $1 AND salon_id = $2', [input.staffId, id]);
    if (!rows[0]) throw new ApiError(400, 'Invalid staff member.', { code: 'VALIDATION_ERROR', fieldErrors: { staffId: 'Invalid staff member.' } });
  }
  if (input.resourceId) {
    const { rows } = await query('SELECT 1 FROM resources WHERE id = $1 AND salon_id = $2', [input.resourceId, id]);
    if (!rows[0]) throw new ApiError(400, 'Invalid resource.', { code: 'VALIDATION_ERROR', fieldErrors: { resourceId: 'Invalid resource.' } });
  }

  // Check for slot conflicts (double-booking prevention).
  const conflict = await checkSlotConflict(
    pool, id, input.date, input.startTime, input.durationMinutes,
    input.staffId, input.resourceId,
  );
  if (conflict) {
    throw new ApiError(409, 'This time slot is already booked for this staff member or chair.', {
      code: 'SLOT_CONFLICT',
      fieldErrors: {
        startTime: 'This time slot is already booked. Choose a different time.',
      },
    });
  }

  // Price each service for the chosen customer type.
  let totalPrice = 0;
  const priced = [];
  for (const entry of input.services) {
    const { name, unit } = await priceForService(id, entry.serviceId ?? entry.id, input.customerType);
    const line = unit * entry.quantity;
    totalPrice += line;
    priced.push({ serviceId: entry.serviceId ?? entry.id, name, price: unit, quantity: entry.quantity });
  }

  const client = await pool.connect();
  let appointmentId;
  try {
    await client.query('BEGIN');
    const customerId = await upsertCustomer(id, input.customer);
    const inserted = await client.query(
      `INSERT INTO appointments
         (salon_id, customer_id, staff_id, resource_id, appointment_date,
          start_time, duration_minutes, customer_type, status, total_price, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING id`,
      [id, customerId, input.staffId, input.resourceId, input.date,
        input.startTime, input.durationMinutes, input.customerType,
        input.status, totalPrice, input.notes],
    );
    appointmentId = inserted.rows[0].id;
    for (const item of priced) {
      await client.query(
        `INSERT INTO appointment_services (appointment_id, service_id, service_name, price, quantity)
         VALUES ($1,$2,$3,$4,$5)`,
        [appointmentId, item.serviceId, item.name, item.price, item.quantity],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const { rows } = await query(`${APPOINTMENT_SELECT} WHERE a.id = $1`, [appointmentId]);
  res.status(201).json({ appointment: await serializeAppointment(rows[0]) });
}

/** PATCH /api/v1/appointments/:id — update status / fields / services. */
async function update(req, res) {
  const appointmentId = Number(req.params.id);
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    throw new ApiError(400, 'Invalid appointment id.', { code: 'INVALID_APPOINTMENT_ID' });
  }
  const id = salonId(req);
  const { rows: existing } = await query(
    'SELECT id FROM appointments WHERE id = $1 AND salon_id = $2',
    [appointmentId, id],
  );
  if (!existing[0]) throw new ApiError(404, 'Appointment not found.', { code: 'APPOINTMENT_NOT_FOUND' });

  const input = validateAppointment(req.body);
  let totalPrice = null;
  if (input.services.length) {
    totalPrice = 0;
    for (const entry of input.services) {
      const { unit } = await priceForService(id, entry.serviceId, input.customerType);
      totalPrice += unit * entry.quantity;
    }
  }
  const customerId = await upsertCustomer(id, input.customer);

  // Check for slot conflicts (double-booking prevention), excluding this appointment.
  const conflict = await checkSlotConflict(
    pool, id, input.date, input.startTime, input.durationMinutes,
    input.staffId, input.resourceId, appointmentId,
  );
  if (conflict) {
    throw new ApiError(409, 'This time slot is already booked for this staff member or chair.', {
      code: 'SLOT_CONFLICT',
      fieldErrors: {
        startTime: 'This time slot is already booked. Choose a different time.',
      },
    });
  }

  await query(
    `UPDATE appointments
        SET customer_id = $3, staff_id = $4, resource_id = $5,
            appointment_date = $6, start_time = $7, duration_minutes = $8,
            customer_type = $9, status = $10, notes = $11,
            total_price = COALESCE($12, total_price), updated_at = now()
      WHERE id = $1 AND salon_id = $2`,
    [appointmentId, id, customerId, input.staffId, input.resourceId,
      input.date, input.startTime, input.durationMinutes, input.customerType,
      input.status, input.notes, totalPrice],
  );

  if (input.services.length) {
    await query('DELETE FROM appointment_services WHERE appointment_id = $1', [appointmentId]);
    for (const entry of input.services) {
      const { name, unit } = await priceForService(id, entry.serviceId ?? entry.id, input.customerType);
      await query(
        `INSERT INTO appointment_services (appointment_id, service_id, service_name, price, quantity)
         VALUES ($1,$2,$3,$4,$5)`,
        [appointmentId, entry.serviceId ?? entry.id, name, unit, entry.quantity],
      );
    }
  }

  const { rows: fresh } = await query(`${APPOINTMENT_SELECT} WHERE a.id = $1`, [appointmentId]);
  res.json({ appointment: await serializeAppointment(fresh[0]) });
}

/** DELETE /api/v1/appointments/:id */
async function remove(req, res) {
  const appointmentId = Number(req.params.id);
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    throw new ApiError(400, 'Invalid appointment id.', { code: 'INVALID_APPOINTMENT_ID' });
  }
  const { rowCount } = await query(
    'DELETE FROM appointments WHERE id = $1 AND salon_id = $2',
    [appointmentId, salonId(req)],
  );
  if (!rowCount) throw new ApiError(404, 'Appointment not found.', { code: 'APPOINTMENT_NOT_FOUND' });
  res.json({ message: 'Appointment deleted.' });
}

/** PATCH /api/v1/appointments/:id/status — quick status change. */
async function updateStatus(req, res) {
  const appointmentId = Number(req.params.id);
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    throw new ApiError(400, 'Invalid appointment id.', { code: 'INVALID_APPOINTMENT_ID' });
  }
  const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
  if (!['confirmed', 'waiting', 'in-service', 'ready-to-pay', 'completed', 'cancelled', 'no-show'].includes(status)) {
    throw new ApiError(400, 'Invalid status.', { code: 'INVALID_STATUS', fieldErrors: { status: 'Invalid status.' } });
  }
  const { rows } = await query(
    `UPDATE appointments SET status = $3, updated_at = now()
      WHERE id = $1 AND salon_id = $2 RETURNING id`,
    [appointmentId, salonId(req), status],
  );
  if (!rows[0]) throw new ApiError(404, 'Appointment not found.', { code: 'APPOINTMENT_NOT_FOUND' });
  const { rows: fresh } = await query(`${APPOINTMENT_SELECT} WHERE a.id = $1`, [appointmentId]);
  res.json({ appointment: await serializeAppointment(fresh[0]) });
}

/** GET /api/v1/appointments/queue — today's active visits for the queue board. */
async function queue(req, res) {
  const id = salonId(req);
  const today = new Date().toISOString().slice(0, 10);
  const { rows } = await query(
    `${APPOINTMENT_SELECT}
      WHERE a.salon_id = $1 AND a.appointment_date = $2::date
        AND a.status IN ('waiting', 'in-service', 'ready-to-pay')
      ORDER BY
        CASE a.status
          WHEN 'waiting' THEN 1
          WHEN 'in-service' THEN 2
          WHEN 'ready-to-pay' THEN 3
        END,
        a.start_time, a.id`,
    [id, today],
  );
  const now = new Date();
  const queueItems = await Promise.all(rows.map(async (row) => {
    const appt = await serializeAppointment(row);
    // Elapsed minutes since start_time today.
    let elapsedMinutes = null;
    if (row.start_time) {
      const [hh, mm] = row.start_time.split(':').map(Number);
      const start = new Date(today);
      start.setHours(hh, mm, 0, 0);
      elapsedMinutes = Math.max(0, Math.floor((now - start) / 60000));
    }
    return { ...appt, elapsedMinutes };
  }));
  res.json({ queue: queueItems });
}

/** GET /api/v1/resources — chairs/rooms for the staff+resource step. */
async function listResources(req, res) {
  const { rows } = await query(
    'SELECT id, name, kind FROM resources WHERE salon_id = $1 ORDER BY kind, name',
    [salonId(req)],
  );
  res.json({ resources: rows.map((row) => ({ id: String(row.id), name: row.name, kind: row.kind })) });
}

module.exports = {
  lookupCustomer,
  list,
  create,
  update,
  updateStatus,
  queue,
  remove,
  listResources,
};
