const { query } = require('../db/pool');
const ApiError = require('../utils/ApiError');

// Customers live in app_users (created automatically when an appointment is
// booked with a phone number). Visit/spend stats come from their appointments.

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);

const isoDay = (value) => (value instanceof Date
  ? value.toISOString().slice(0, 10)
  : String(value ?? '').slice(0, 10));

const CUSTOMER_COLUMNS = `
  u.id, u.name, u.phone, u.email, u.gender,
  to_char(u.dob, 'YYYY-MM-DD') AS dob, u.notes, u.created_at,
  COUNT(a.id) FILTER (WHERE a.status NOT IN ('cancelled', 'no-show')) AS visits,
  COALESCE(SUM(a.total_price) FILTER (
    WHERE a.status NOT IN ('cancelled', 'no-show')
  ), 0) AS total_spend,
  MAX(a.appointment_date) FILTER (
    WHERE a.status NOT IN ('cancelled', 'no-show') AND a.appointment_date <= CURRENT_DATE
  ) AS last_visit`;

function serializeCustomer(row) {
  return {
    id: String(row.id),
    name: row.name,
    phone: row.phone,
    email: row.email,
    gender: row.gender,
    dob: row.dob,
    notes: row.notes,
    createdAt: isoDay(row.created_at),
    visits: Number(row.visits ?? 0),
    totalSpend: num(row.total_spend),
    lastVisit: row.last_visit ? isoDay(row.last_visit) : null,
  };
}

async function customersFor(salon, customerId = null) {
  const params = [salon];
  let sql = `SELECT ${CUSTOMER_COLUMNS}
               FROM app_users u
               LEFT JOIN appointments a ON a.customer_id = u.id
              WHERE u.salon_id = $1`;
  if (customerId) {
    params.push(customerId);
    sql += ' AND u.id = $2';
  }
  sql += ' GROUP BY u.id';
  if (!customerId) sql += ' ORDER BY u.name, u.id';
  const { rows } = await query(sql, params);
  return rows;
}

/** GET /api/v1/customers — every customer with visit/spend stats. */
async function list(req, res) {
  const rows = await customersFor(salonId(req));
  res.json({ customers: rows.map(serializeCustomer) });
}

/** GET /api/v1/customers/:id — customer + recent appointment history. */
async function detail(req, res) {
  const customerId = Number(req.params.id);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new ApiError(400, 'Invalid customer id.', { code: 'INVALID_CUSTOMER_ID' });
  }
  const rows = await customersFor(salonId(req), customerId);
  if (!rows[0]) {
    throw new ApiError(404, 'Customer not found.', { code: 'CUSTOMER_NOT_FOUND' });
  }
  const { rows: appointments } = await query(
    `SELECT a.id, to_char(a.appointment_date, 'YYYY-MM-DD') AS day,
            to_char(a.start_time, 'HH24:MI') AS start_time,
            a.duration_minutes, a.status, a.total_price,
            s.name AS staff_name,
            (SELECT string_agg(service_name, ' + ' ORDER BY id)
               FROM appointment_services WHERE appointment_id = a.id) AS services
       FROM appointments a
       LEFT JOIN staff s ON s.id = a.staff_id
      WHERE a.customer_id = $1
      ORDER BY a.appointment_date DESC, a.start_time DESC
      LIMIT 12`,
    [rows[0].id],
  );
  res.json({
    customer: serializeCustomer(rows[0]),
    appointments: appointments.map((row) => ({
      id: String(row.id),
      date: row.day,
      startTime: row.start_time,
      durationMinutes: row.duration_minutes,
      status: row.status,
      totalPrice: num(row.total_price),
      staffName: row.staff_name,
      services: row.services ?? '',
    })),
  });
}

/** PATCH /api/v1/customers/:id — correct phone/email/name (wrong numbers
 *  are correctable). */
async function update(req, res) {
  const customerId = Number(req.params.id);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new ApiError(400, 'Invalid customer id.', { code: 'INVALID_CUSTOMER_ID' });
  }
  const salon = salonId(req);
  const { name, phone, email } = req.body || {};
  const updates = [];
  const values = [salon, customerId];
  let i = 3;
  if (typeof name === 'string' && name.trim()) {
    updates.push(`name = $${i++}`);
    values.push(name.trim());
  }
  if (typeof phone === 'string' && phone.trim()) {
    updates.push(`phone = $${i++}`);
    values.push(phone.trim());
  }
  if (typeof email === 'string' && email.trim()) {
    updates.push(`email = $${i++}`);
    values.push(email.trim());
  }
  if (!updates.length) {
    throw new ApiError(400, 'Nothing to update.', { code: 'NOTHING_TO_UPDATE' });
  }
  const { rows } = await query(
    `UPDATE app_users SET ${updates.join(', ')}, updated_at = now()
     WHERE id = $2 AND salon_id = $1 RETURNING id, name, phone, email`,
    values,
  );
  if (!rows[0]) throw new ApiError(404, 'Customer not found.', { code: 'CUSTOMER_NOT_FOUND' });
  res.json({ customer: rows[0] });
}

/** DELETE /api/v1/customers/:id — appointment history stays, customer cleared. */
async function remove(req, res) {
  const customerId = Number(req.params.id);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new ApiError(400, 'Invalid customer id.', { code: 'INVALID_CUSTOMER_ID' });
  }
  const { rowCount } = await query(
    'DELETE FROM app_users WHERE id = $1 AND salon_id = $2',
    [customerId, salonId(req)],
  );
  if (!rowCount) {
    throw new ApiError(404, 'Customer not found.', { code: 'CUSTOMER_NOT_FOUND' });
  }
  res.json({ message: 'Customer deleted.' });
}

module.exports = { list, detail, update, remove };