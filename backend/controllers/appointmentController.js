const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateCustomer,
  validateAppointment,
} = require('../utils/appointmentValidation');
const { consumeRecipe } = require('../utils/stockConsumption');
const { cancelRemindersForAppointment } = require('../controllers/messageController');

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);

/** T25 — consume stock recipes for a COMPLETED appointment, exactly once.
 *
 *  Each recipe line deducts under the reference APPT:{id}:{productId};
 *  the pre-check guard makes retries and re-completion no-ops, and a
 *  cancelled/no-show appointment never reaches this path (zero consumed).
 *  `overrides` lets staff record the ACTUAL amount used per product
 *  (editable actuals); missing entries fall back to the recipe amount.
 *  Shortages never block completion — they are reported for the UI.
 *
 *  Caller passes its own transaction client so consumption commits
 *  atomically with the status change.
 */
async function consumeAppointmentStock(client, { salon, appointmentId, serviceIds, overrides, userId }) {
  if (!serviceIds.length) return [];

  const { rows: recipes } = await client.query(
    `SELECT r.id, r.service_id, r.product_id, r.amount, p.name AS product_name
       FROM service_recipes r
       JOIN inventory_products p ON p.id = r.product_id
      WHERE r.salon_id = $1 AND r.service_id = ANY($2::bigint[])
      ORDER BY r.id`,
    [salon, serviceIds],
  );
  if (!recipes.length) return [];

  const overrideList = Array.isArray(overrides) ? overrides : [];
  const shortages = [];
  for (const recipe of recipes) {
    const override = overrideList.find(
      (entry) => entry && Number(entry.productId) === Number(recipe.product_id),
    );
    const amount = override && Number.isFinite(Number(override.amount)) && Number(override.amount) > 0
      ? Number(override.amount)
      : Number(recipe.amount);
    const result = await consumeRecipe(client, {
      salon,
      productId: recipe.product_id,
      amount,
      reference: `APPT:${appointmentId}:${recipe.product_id}`,
      reason: 'Service consumption',
      userId,
    });
    if (result.missing > 0) {
      shortages.push({
        productId: String(recipe.product_id),
        productName: recipe.product_name,
        requested: result.requested,
        deducted: result.deducted,
        missing: result.missing,
      });
    }
  }
  return shortages;
}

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
    'SELECT name, price, category_prices FROM services WHERE id = $1 AND salon_id = $2 AND is_active',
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
  const id = salonId(req);
  const phone = typeof req.query.phone === 'string' ? req.query.phone.trim() : '';
  const name = typeof req.query.name === 'string' ? req.query.name.trim() : '';

  if (!phone && !name) {
    throw new ApiError(400, 'Phone number or name is required.', {
      code: 'MISSING_SEARCH',
      fieldErrors: { phone: 'Phone number or name is required.' },
    });
  }

  let rows;
  if (phone) {
    // Normalise: strip non-digits, try with + prefix.
    const digits = phone.replace(/\D/g, '');
    const withPlus = digits.length ? `+${digits}` : '';
    const { rows: byPhone } = await query(
      `SELECT id, name, phone, email, gender, to_char(dob, 'YYYY-MM-DD') AS dob,
              last_service_date, last_service_name, last_staff_name
         FROM app_users
        WHERE salon_id = $1 AND phone = $2`,
      [id, withPlus],
    );
    let found = byPhone[0];
    if (!found && digits.length) {
      const { rows: alt } = await query(
        `SELECT id, name, phone, email, gender, to_char(dob, 'YYYY-MM-DD') AS dob,
                last_service_date, last_service_name, last_staff_name
           FROM app_users
          WHERE salon_id = $1 AND phone = $2`,
        [id, digits],
      );
      found = alt[0];
    }
    rows = found ? [found] : [];
  } else {
    // Name search — ILIKE for fuzzy matching, return all matches (family numbers).
    const { rows: byName } = await query(
      `SELECT id, name, phone, email, gender, to_char(dob, 'YYYY-MM-DD') AS dob,
              last_service_date, last_service_name, last_staff_name
         FROM app_users
        WHERE salon_id = $1 AND name ILIKE $2
        ORDER BY last_service_date DESC NULLS LAST, name
         LIMIT 20`,
      [id, `%${name}%`],
    );
    rows = byName;
  }

  res.json({
    customers: rows.map((row) => ({
      id: String(row.id), name: row.name, phone: row.phone,
      email: row.email, gender: row.gender, dob: row.dob,
      lastServiceDate: row.last_service_date,
      lastServiceName: row.last_service_name,
      lastStaffName: row.last_staff_name,
    })),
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

/** Check that staff is eligible for each service via staff_services join table.
 *  Returns the first ineligible service id or null.
 *  If a service has no staff_services entries, any staff can perform it
 *  (default allow); restrictions only apply when entries exist.
 */
async function checkStaffEligible(salonId, staffId, serviceIds) {
  if (!staffId || !serviceIds.length) return null;
  const { rows } = await query(
    `SELECT DISTINCT ss.service_id
       FROM staff_services ss
       WHERE ss.staff_id = $1 AND ss.service_id = ANY($2::bigint[])`,
    [staffId, serviceIds],
  );
  const eligibleIds = new Set(rows.map((r) => Number(r.service_id)));
  // Determine which service_ids have ANY staff restrictions at all
  const { rows: restricted } = await query(
    `SELECT DISTINCT service_id FROM staff_services WHERE service_id = ANY($1::bigint[])`,
    [serviceIds],
  );
  const restrictedIds = new Set(restricted.map((r) => Number(r.service_id)));
  for (const sid of serviceIds) {
    // Only enforce eligibility if the service has restrictions defined
    if (restrictedIds.has(Number(sid)) && !eligibleIds.has(Number(sid))) return sid;
  }
  return null;
}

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
/** T27 — staff availability for NEW bookings.
 *
 *  Leave (a `staff_leave` range or an attendance 'leave' mark) blocks new
 *  bookings on the affected days; an active break pauses new same-day
 *  bookings until it ends. Existing appointments are never touched here —
 *  they are flagged for reassignment when availability is removed. */
async function checkStaffAvailability(executor, salon, staffId, date) {
  if (!staffId) return;

  const { rows: leaveRows } = await executor.query(
    `SELECT 1 FROM staff_leave
      WHERE salon_id = $1 AND staff_id = $2
        AND start_date <= $3::date AND end_date >= $3::date
      LIMIT 1`,
    [salon, staffId, date],
  );
  if (leaveRows[0]) {
    throw new ApiError(409, 'This staff member is on leave — choose another staff member or date.', {
      code: 'STAFF_ON_LEAVE',
      fieldErrors: { staffId: 'Staff member is on leave.' },
    });
  }

  const { rows: markRows } = await executor.query(
    `SELECT 1 FROM attendance
      WHERE salon_id = $1 AND staff_id = $2 AND day = $3::date AND status = 'leave'
      LIMIT 1`,
    [salon, staffId, date],
  );
  if (markRows[0]) {
    throw new ApiError(409, 'This staff member is on leave — choose another staff member or date.', {
      code: 'STAFF_ON_LEAVE',
      fieldErrors: { staffId: 'Staff member is on leave.' },
    });
  }

  // An active break pauses NEW same-day bookings (future days unaffected).
  const { rows: breakRows } = await executor.query(
    `SELECT 1 FROM attendance
      WHERE salon_id = $1 AND staff_id = $2
        AND day = CURRENT_DATE
        AND CURRENT_DATE = $3::date
        AND break_started_at IS NOT NULL AND break_ended_at IS NULL
      LIMIT 1`,
    [salon, staffId, date],
  );
  if (breakRows[0]) {
    throw new ApiError(409, 'This staff member is on break — new same-day bookings are paused until the break ends.', {
      code: 'STAFF_ON_BREAK',
      fieldErrors: { staffId: 'Staff member is on break.' },
    });
  }
}

async function create(req, res) {
  const input = validateAppointment(req.body);
  const id = salonId(req);

  // Validate staff / resource belong to this salon.
  if (input.staffId) {
    const { rows } = await query('SELECT 1 FROM staff WHERE id = $1 AND salon_id = $2', [input.staffId, id]);
    if (!rows[0]) throw new ApiError(400, 'Invalid staff member.', { code: 'VALIDATION_ERROR', fieldErrors: { staffId: 'Invalid staff member.' } });
  }

  // T27: leave/break availability for the new booking.
  await checkStaffAvailability(pool, id, input.staffId, input.date);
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

  // Staff eligibility: staff must be eligible for each service via staff_services.
  if (input.staffId) {
    const ineligible = await checkStaffEligible(id, input.staffId, priced.map((p) => p.serviceId));
    if (ineligible) {
      const svc = await query('SELECT name FROM services WHERE id = $1 AND salon_id = $2', [ineligible, id]);
      throw new ApiError(400, 'Staff member is not eligible for this service.', {
        code: 'STAFF_NOT_ELIGIBLE',
        fieldErrors: { staffId: `Staff member is not eligible for ${svc.rows[0]?.name || 'this service'}.` },
      });
    }
  }

  const client = await pool.connect();
  let appointmentId;
  let customerId;
  try {
    await client.query('BEGIN');
    customerId = await upsertCustomer(id, input.customer);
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

  // Track last service/stylist for completed appointments so the front desk
  // can offer a fast "repeat visit" experience (T14).
  if (input.status === 'completed' && input.staffId) {
    const serviceName = priced.length > 0 ? priced[0].name : null;
    await query(
      `UPDATE app_users
         SET last_service_date = $2, last_service_name = $3,
             last_staff_id = $4, last_staff_name = $5,
             updated_at = now()
       WHERE id = $1 AND salon_id = $6`,
      [customerId, input.date, serviceName, input.staffId,
        input.staffId ? (await query('SELECT name FROM staff WHERE id = $1', [input.staffId])).rows[0]?.name : null,
        id],
    );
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
    'SELECT id, staff_id, appointment_date, start_time FROM appointments WHERE id = $1 AND salon_id = $2',
    [appointmentId, id],
  );
  if (!existing[0]) throw new ApiError(404, 'Appointment not found.', { code: 'APPOINTMENT_NOT_FOUND' });

  const input = validateAppointment(req.body);

  // T27: availability is enforced when the staff assignment CHANGES (a new
  // assignment must respect leave/break). Editing an existing flagged
  // appointment stays allowed — the owner needs to reassign or cancel it.
  const staffChanged = input.staffId
    && Number(existing[0].staff_id) !== Number(input.staffId);
  if (staffChanged) {
    await checkStaffAvailability(pool, id, input.staffId, input.date);
  }
  let totalPrice = null;
  if (input.services.length) {
    totalPrice = 0;
    for (const entry of input.services) {
      const { unit } = await priceForService(id, entry.serviceId, input.customerType);
      totalPrice += unit * entry.quantity;
    }
  }

  // Staff eligibility: staff must be eligible for each service via staff_services.
  if (input.staffId && input.services.length) {
    const ineligible = await checkStaffEligible(id, input.staffId, input.services.map((e) => e.serviceId));
    if (ineligible) {
      const svc = await query('SELECT name FROM services WHERE id = $1 AND salon_id = $2', [ineligible, id]);
      throw new ApiError(400, 'Staff member is not eligible for this service.', {
        code: 'STAFF_NOT_ELIGIBLE',
        fieldErrors: { staffId: `Staff member is not eligible for ${svc.rows[0]?.name || 'this service'}.` },
      });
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

  // T30: changing a booking suppresses its old reminders (a reschedule
  // creates a fresh reminder instead). Cancelling an appointment also
  // cancels its pending reminders.
  const bookingChanged =
    (input.date && input.date !== existing[0].appointment_date.toISOString().slice(0, 10)) ||
    (input.startTime && input.startTime !== existing[0].start_time) ||
    (input.staffId && Number(input.staffId) !== Number(existing[0].staff_id)) ||
    (input.status === 'cancelled' || input.status === 'no-show');
  if (bookingChanged) {
    await cancelRemindersForAppointment(pool, id, appointmentId);
  }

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

  // Track last service/stylist for completed appointments (T14).
  if (input.status === 'completed' && input.staffId) {
    const serviceName = input.services.length > 0
      ? (await priceForService(id, input.services[0].serviceId ?? input.services[0].id, input.customerType)).name
      : null;
    const staffName = (await query('SELECT name FROM staff WHERE id = $1', [input.staffId])).rows[0]?.name;
    await query(
      `UPDATE app_users
         SET last_service_date = $2, last_service_name = $3,
             last_staff_id = $4, last_staff_name = $5,
             updated_at = now()
       WHERE id = $1 AND salon_id = $6`,
      [customerId, input.date, serviceName, input.staffId, staffName, id],
    );
  }

  // T25: completing a service consumes its stock recipes (once).
  let stockAlerts = [];
  if (input.status === 'completed') {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      stockAlerts = await consumeAppointmentStock(client, {
        salon: id,
        appointmentId,
        serviceIds: input.services.map((e) => e.serviceId ?? e.id),
        overrides: req.body?.consumption,
        userId: req.user.id,
      });
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  const { rows: fresh } = await query(`${APPOINTMENT_SELECT} WHERE a.id = $1`, [appointmentId]);
  res.json({ appointment: await serializeAppointment(fresh[0]), stockAlerts });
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

  // Track last service/stylist when status becomes completed (T14).
  // T25: completing also consumes the booked services' stock recipes once.
  let stockAlerts = [];
  if (status === 'completed') {
    const salon = salonId(req);
    const { rows: fresh } = await query(`${APPOINTMENT_SELECT} WHERE a.id = $1`, [appointmentId]);
    const appt = fresh[0];
    if (appt.customer_id && appt.staff_id) {
      const serviceName = appt.services.length > 0 ? appt.services[0].name : null;
      const staffName = appt.staff_name;
      await query(
        `UPDATE app_users
           SET last_service_date = $2, last_service_name = $3,
               last_staff_id = $4, last_staff_name = $5,
               updated_at = now()
         WHERE id = $1 AND salon_id = $6`,
        [appt.customer_id, appt.appointment_date, serviceName, appt.staff_id, staffName, salon],
      );
    }

    const { rows: apptServices } = await query(
      'SELECT service_id FROM appointment_services WHERE appointment_id = $1',
      [appointmentId],
    );
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      stockAlerts = await consumeAppointmentStock(client, {
        salon,
        appointmentId,
        serviceIds: apptServices.map((row) => row.service_id),
        overrides: req.body?.consumption,
        userId: req.user.id,
      });
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  const { rows: fresh2 } = await query(`${APPOINTMENT_SELECT} WHERE a.id = $1`, [appointmentId]);
  res.json({ appointment: await serializeAppointment(fresh2[0]), stockAlerts });
}

/** POST /api/v1/appointments/repeat — create a new appointment based on a
 *  previous one, using current prices. Body: { appointmentId, date?, startTime?,
 *  status? } */
async function repeat(req, res) {
  const appointmentId = Number(req.body?.appointmentId);
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    throw new ApiError(400, 'Invalid appointment id.', { code: 'INVALID_APPOINTMENT_ID' });
  }
  const id = salonId(req);

  // Fetch the original appointment with its services.
  const { rows } = await query(`${APPOINTMENT_SELECT} WHERE a.id = $1 AND a.salon_id = $2`, [appointmentId, id]);
  if (!rows[0]) throw new ApiError(404, 'Appointment not found.', { code: 'APPOINTMENT_NOT_FOUND' });
  const original = rows[0];

  // Fetch the original appointment's services (APPOINTMENT_SELECT doesn't include them).
  const originalServices = await servicesFor(appointmentId);

  const date = typeof req.body.date === 'string' ? req.body.date.trim() : new Date().toISOString().slice(0, 10);
  const startTime = typeof req.body.startTime === 'string' ? req.body.startTime.trim() : original.start_time;
  const status = typeof req.body.status === 'string' ? req.body.status.trim() : 'waiting';

  // Re-price services at current prices (T14: repeat visit uses current prices).
  let totalPrice = 0;
  const priced = [];
  for (const entry of originalServices) {
    const { name, unit } = await priceForService(id, entry.serviceId, original.customer_type);
    const line = unit * entry.quantity;
    totalPrice += line;
    priced.push({ serviceId: entry.serviceId, name, price: unit, quantity: entry.quantity });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const inserted = await client.query(
      `INSERT INTO appointments
         (salon_id, customer_id, staff_id, resource_id, appointment_date,
          start_time, duration_minutes, customer_type, status, total_price, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING id`,
      [id, original.customer_id, original.staff_id, original.resource_id,
        date, startTime, original.duration_minutes, original.customer_type,
        status, totalPrice, original.notes],
    );
    const newId = inserted.rows[0].id;
    for (const item of priced) {
      await client.query(
        `INSERT INTO appointment_services (appointment_id, service_id, service_name, price, quantity)
         VALUES ($1,$2,$3,$4,$5)`,
        [newId, item.serviceId, item.name, item.price, item.quantity],
      );
    }
    await client.query('COMMIT');

    const { rows: fresh } = await query(`${APPOINTMENT_SELECT} WHERE a.id = $1`, [newId]);
    res.status(201).json({ appointment: await serializeAppointment(fresh[0]) });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** POST /api/v1/appointments/customers/merge — merge one customer into
 *  another. Body: { fromCustomerId, toCustomerId }.
 *  Moves all appointments from `fromCustomerId` to `toCustomerId`,
 *  then deletes `fromCustomerId`. (T14: shared family numbers / review before merge.) */
async function mergeCustomers(req, res) {
  const fromCustomerId = Number(req.body?.fromCustomerId);
  const toCustomerId = Number(req.body?.toCustomerId);
  if (!Number.isInteger(fromCustomerId) || fromCustomerId <= 0) {
    throw new ApiError(400, 'Invalid fromCustomerId.', { code: 'INVALID_CUSTOMER_ID' });
  }
  if (!Number.isInteger(toCustomerId) || toCustomerId <= 0) {
    throw new ApiError(400, 'Invalid toCustomerId.', { code: 'INVALID_CUSTOMER_ID' });
  }
  if (fromCustomerId === toCustomerId) {
    throw new ApiError(400, 'fromCustomerId and toCustomerId must differ.', { code: 'SAME_CUSTOMER' });
  }
  const id = salonId(req);

  // Verify both customers belong to this salon.
  const { rows: customers } = await query(
    `SELECT id FROM app_users WHERE id = ANY($1::bigint[]) AND salon_id = $2`,
    [[fromCustomerId, toCustomerId], id],
  );
  if (customers.length !== 2) {
    throw new ApiError(404, 'One or both customers not found.', { code: 'CUSTOMER_NOT_FOUND' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Move all appointments from `fromCustomerId` to `toCustomerId`.
    await client.query(
      `UPDATE appointments SET customer_id = $2, updated_at = now()
       WHERE customer_id = $1 AND salon_id = $3`,
      [fromCustomerId, toCustomerId, id],
    );
    // Delete the source customer.
    await client.query('DELETE FROM app_users WHERE id = $1 AND salon_id = $2', [fromCustomerId, id]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  res.json({ message: 'Customers merged successfully.', fromCustomerId, toCustomerId });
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

/** GET /api/v1/appointments/eligible-services?staffId=X — services a staff
 *  member is eligible to perform via staff_services. Without staffId, returns
 *  all active services. */
async function listEligibleServices(req, res) {
  const id = salonId(req);
  const staffId = typeof req.query.staffId === 'string' ? Number(req.query.staffId) : null;
  if (staffId) {
    const { rows } = await query(
      `SELECT ${SERVICE_COLUMNS} FROM services
       WHERE salon_id = $1 AND is_active
         AND id IN (SELECT service_id FROM staff_services WHERE staff_id = $2)
       ORDER BY name`,
      [id, staffId],
    );
    res.json({ services: rows.map(serializeService) });
  } else {
    const { rows } = await query(
      `SELECT ${SERVICE_COLUMNS} FROM services WHERE salon_id = $1 AND is_active ORDER BY name`,
      [id],
    );
    res.json({ services: rows.map(serializeService) });
  }
}

module.exports = {
  lookupCustomer,
  list,
  create,
  update,
  updateStatus,
  queue,
  repeat,
  mergeCustomers,
  remove,
  listResources,
  listEligibleServices,
};
