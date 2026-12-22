const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const { validateBill } = require('../utils/billValidation');

// Bills are record-only: no payment is processed on the platform. The
// payment method is stored purely as a record of how the customer paid.

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);

const isoDay = (value) => (value instanceof Date
  ? value.toISOString().slice(0, 10)
  : String(value ?? '').slice(0, 10));

const BILL_SELECT = `
  SELECT b.id, b.customer_name, b.customer_phone, b.bill_date, b.customer_type,
         b.payment_method, b.subtotal, b.discount, b.total, b.notes, b.created_at
    FROM bills b`;

async function itemsFor(billId) {
  const { rows } = await query(
    `SELECT item_type, item_id, name, price, quantity
       FROM bill_items WHERE bill_id = $1 ORDER BY id`,
    [billId],
  );
  return rows.map((row) => ({
    type: row.item_type,
    itemId: row.item_id == null ? null : String(row.item_id),
    name: row.name,
    price: num(row.price),
    quantity: row.quantity,
  }));
}

async function serializeBill(row) {
  return {
    id: String(row.id),
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    date: isoDay(row.bill_date),
    customerType: row.customer_type,
    paymentMethod: row.payment_method,
    subtotal: num(row.subtotal),
    discount: num(row.discount),
    total: num(row.total),
    notes: row.notes,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    items: await itemsFor(row.id),
  };
}

/** Price of one service for a customer type (category price, else base). */
async function servicePrice(salon, serviceId, customerType) {
  const { rows } = await query(
    'SELECT name, price, category_prices FROM services WHERE id = $1 AND salon_id = $2',
    [serviceId, salon],
  );
  if (!rows[0]) {
    throw new ApiError(400, 'Some selected services are no longer available.', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { services: 'Some selected services are no longer available.' },
    });
  }
  const categoryPrice = rows[0].category_prices?.[customerType];
  const unit = Number.isFinite(categoryPrice) && categoryPrice >= 0
    ? num(categoryPrice)
    : num(rows[0].price);
  return { name: rows[0].name, unit };
}

async function addonPrice(salon, addonId) {
  const { rows } = await query(
    'SELECT name, price FROM service_addons WHERE id = $1 AND salon_id = $2',
    [addonId, salon],
  );
  if (!rows[0]) {
    throw new ApiError(400, 'Some selected add-ons are no longer available.', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { addons: 'Some selected add-ons are no longer available.' },
    });
  }
  return { name: rows[0].name, unit: num(rows[0].price) };
}

/** GET /api/v1/bills — every bill with its line items, newest first. */
async function list(req, res) {
  const { rows } = await query(
    `${BILL_SELECT} WHERE b.salon_id = $1 ORDER BY b.bill_date DESC, b.id DESC`,
    [salonId(req)],
  );
  res.json({ bills: await Promise.all(rows.map(serializeBill)) });
}

/** POST /api/v1/bills — save a bill record (no payment is processed). */
async function create(req, res) {
  const input = validateBill(req.body);
  const salon = salonId(req);

  // Price every line: services honour the women/men/child category price,
  // add-ons use their base price.
  let subtotal = 0;
  const lines = [];
  for (const entry of input.services) {
    const { name, unit } = await servicePrice(salon, entry.id, input.customerType);
    subtotal += unit * entry.quantity;
    lines.push({ type: 'service', id: entry.id, name, price: unit, quantity: entry.quantity });
  }
  for (const entry of input.addons) {
    const { name, unit } = await addonPrice(salon, entry.id);
    subtotal += unit * entry.quantity;
    lines.push({ type: 'addon', id: entry.id, name, price: unit, quantity: entry.quantity });
  }
  const discount = Math.min(input.discount, subtotal);
  const total = Math.max(subtotal - discount, 0);

  const client = await pool.connect();
  let billId;
  try {
    await client.query('BEGIN');
    const inserted = await client.query(
      `INSERT INTO bills
         (salon_id, customer_name, customer_phone, bill_date, customer_type,
          payment_method, subtotal, discount, total, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING id`,
      [salon, input.customerName, input.customerPhone, input.billDate,
        input.customerType, input.paymentMethod, subtotal, discount, total, input.notes],
    );
    billId = inserted.rows[0].id;
    for (const line of lines) {
      await client.query(
        `INSERT INTO bill_items (bill_id, item_type, item_id, name, price, quantity)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [billId, line.type, line.id, line.name, line.price, line.quantity],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const { rows } = await query(`${BILL_SELECT} WHERE b.id = $1`, [billId]);
  res.status(201).json({ bill: await serializeBill(rows[0]) });
}

/** DELETE /api/v1/bills/:id */
async function remove(req, res) {
  const billId = Number(req.params.id);
  if (!Number.isInteger(billId) || billId <= 0) {
    throw new ApiError(400, 'Invalid bill id.', { code: 'INVALID_BILL_ID' });
  }
  const { rowCount } = await query(
    'DELETE FROM bills WHERE id = $1 AND salon_id = $2',
    [billId, salonId(req)],
  );
  if (!rowCount) throw new ApiError(404, 'Bill not found.', { code: 'BILL_NOT_FOUND' });
  res.json({ message: 'Bill deleted.' });
}

module.exports = { list, create, remove };