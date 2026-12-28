// T19 — advances and customer dues.
//
// Customer balances are DERIVED, never stored, so they cannot drift:
//   net = SUM(advances) + SUM(payments) - SUM(final bill totals for customer)
//   net < 0 → amountDue = -net (customer owes the salon)
//   net > 0 → advanceBalance = net (customer has prepaid credit)
//
// Recording a payment never re-counts the sale: bill totals are read, not
// written, and every ledger row is an insert (no update-in-place of money).
const { query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateAdvance,
  validateCustomerPayment,
} = require('../utils/duesValidation');

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);

/** Customer must exist in this salon — credit always needs an identifiable
 *  customer (guest/walk-in bills without a customer link never enter dues). */
async function requireCustomer(salon, customerId) {
  const { rows } = await query(
    'SELECT id, name, phone FROM app_users WHERE id = $1 AND salon_id = $2',
    [customerId, salon],
  );
  if (!rows[0]) {
    throw new ApiError(404, 'Customer not found.', { code: 'CUSTOMER_NOT_FOUND' });
  }
  return rows[0];
}

/** Derived balance + full ledger history for one customer. */
async function duesFor(salon, customerId) {
  const customer = await requireCustomer(salon, customerId);

  const { rows } = await query(
    `SELECT
       COALESCE(SUM(d.amount) FILTER (WHERE d.type = 'advance'), 0) AS advances,
       COALESCE(SUM(d.amount) FILTER (WHERE d.type = 'payment'), 0) AS payments
     FROM customer_dues d
     WHERE d.customer_id = $1 AND d.salon_id = $2`,
    [customerId, salon],
  );
  const { rows: billedRows } = await query(
    `SELECT COALESCE(SUM(b.total), 0) AS billed
       FROM bills b
      WHERE b.customer_id = $1 AND b.salon_id = $2 AND b.status = 'final'`,
    [customerId, salon],
  );
  const { rows: history } = await query(
    `SELECT d.id, d.type, d.amount, d.method, d.description,
            d.bill_id, b.total AS bill_total,
            to_char(d.created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF') AS created_at
       FROM customer_dues d
       LEFT JOIN bills b ON b.id = d.bill_id
      WHERE d.customer_id = $1 AND d.salon_id = $2
      ORDER BY d.created_at DESC, d.id DESC`,
    [customerId, salon],
  );

  const advances = num(rows[0].advances);
  const payments = num(rows[0].payments);
  const billed = num(billedRows[0].billed);
  const net = advances + payments - billed;

  return {
    customerId: String(customer.id),
    customerName: customer.name,
    customerPhone: customer.phone,
    // Positive = customer owes the salon (udhaar). Zero = settled.
    amountDue: net < 0 ? Math.round(-net * 100) / 100 : 0,
    // Positive = customer has prepaid credit available.
    advanceBalance: net > 0 ? Math.round(net * 100) / 100 : 0,
    totalBilled: billed,
    totalAdvances: advances,
    totalPayments: payments,
    history: history.map((row) => ({
      id: String(row.id),
      type: row.type,
      amount: num(row.amount),
      method: row.method,
      description: row.description,
      billId: row.bill_id == null ? null : String(row.bill_id),
      billTotal: row.bill_total == null ? null : num(row.bill_total),
      createdAt: row.created_at,
    })),
  };
}

/** GET /api/v1/customers/:id/dues — balance + payment history. */
async function summary(req, res) {
  const customerId = Number(req.params.id);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new ApiError(400, 'Invalid customer id.', { code: 'INVALID_CUSTOMER_ID' });
  }
  res.json({ dues: await duesFor(salonId(req), customerId) });
}

/** POST /api/v1/customers/:id/advance — record money prepaid by a customer.
 *  Body: { amount: number, description?: string }
 */
async function recordAdvance(req, res) {
  const customerId = Number(req.params.id);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new ApiError(400, 'Invalid customer id.', { code: 'INVALID_CUSTOMER_ID' });
  }
  const input = validateAdvance(req.body);
  const salon = salonId(req);
  await requireCustomer(salon, customerId);

  await query(
    `INSERT INTO customer_dues (salon_id, customer_id, type, amount, description, created_by)
     VALUES ($1, $2, 'advance', $3, $4, $5)`,
    [salon, customerId, input.amount, input.description, req.user.id],
  );
  res.status(201).json({ dues: await duesFor(salon, customerId) });
}

/** POST /api/v1/customers/:id/payments — record money collected against dues.
 *  Body: { amount: number, billId?: number, method?: 'cash'|'card'|'upi', description?: string }
 *
 *  When billId is given it must be a bill of this salon (it is recorded as
 *  the settled bill for history; the bill's own total is never altered, so
 *  the sale stays counted exactly once).
 */
async function recordCustomerPayment(req, res) {
  const customerId = Number(req.params.id);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new ApiError(400, 'Invalid customer id.', { code: 'INVALID_CUSTOMER_ID' });
  }
  const input = validateCustomerPayment(req.body);
  const salon = salonId(req);
  await requireCustomer(salon, customerId);

  if (input.billId != null) {
    const { rows: billRows } = await query(
      'SELECT id FROM bills WHERE id = $1 AND salon_id = $2',
      [input.billId, salon],
    );
    if (!billRows[0]) {
      throw new ApiError(404, 'Bill not found.', { code: 'BILL_NOT_FOUND' });
    }
  }

  await query(
    `INSERT INTO customer_dues (salon_id, customer_id, bill_id, type, amount, method, description, created_by)
     VALUES ($1, $2, $3, 'payment', $4, $5, $6, $7)`,
    [salon, customerId, input.billId, input.amount, input.method, input.description, req.user.id],
  );
  res.status(201).json({ dues: await duesFor(salon, customerId) });
}

/** GET /api/v1/customers/dues — every customer with a non-zero balance.
 *  Answers the owner's question "who still owes money?" (and who has credit).
 */
async function duesList(req, res) {
  const salon = salonId(req);
  const { rows } = await query(
    `SELECT u.id, u.name, u.phone,
            COALESCE(SUM(d.amount) FILTER (WHERE d.type = 'advance'), 0)
          + COALESCE(SUM(d.amount) FILTER (WHERE d.type = 'payment'), 0)
          - MAX(bb.billed) AS net
       FROM app_users u
       LEFT JOIN customer_dues d
         ON d.customer_id = u.id AND d.salon_id = u.salon_id
       LEFT JOIN LATERAL (
         SELECT COALESCE(SUM(b.total), 0) AS billed
           FROM bills b
          WHERE b.customer_id = u.id AND b.salon_id = u.salon_id AND b.status = 'final'
       ) bb ON true
      WHERE u.salon_id = $1
      GROUP BY u.id, u.name, u.phone
     HAVING COALESCE(SUM(d.amount) FILTER (WHERE d.type = 'advance'), 0)
          + COALESCE(SUM(d.amount) FILTER (WHERE d.type = 'payment'), 0)
          - MAX(bb.billed) <> 0
      ORDER BY u.name, u.id`,
    [salon],
  );

  const customers = rows.map((row) => {
    const net = num(row.net);
    return {
      id: String(row.id),
      name: row.name,
      phone: row.phone,
      amountDue: net < 0 ? Math.round(-net * 100) / 100 : 0,
      advanceBalance: net > 0 ? Math.round(net * 100) / 100 : 0,
    };
  });
  res.json({ customers });
}

module.exports = { summary, recordAdvance, recordCustomerPayment, duesList, duesFor };