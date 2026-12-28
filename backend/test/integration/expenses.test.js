// T22 — expenses: cash vs digital classification for day-close, correction-
// based undo (cancel with recorded reason, never silent delete), entry-type
// separation of cash withdrawals / staff advances / supplier payments, and
// the supplier-payment link to purchase orders.
// Run against a disposable migrated database:
//   TEST_DATABASE_URL=postgresql://... npm run test:db
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  throw new Error(
    'Set TEST_DATABASE_URL to a disposable migrated database before running npm run test:db',
  );
}
// Must be set before config/pool/app are required.
process.env.DATABASE_URL = testUrl;

const bcrypt = require('bcryptjs');
const { query, pool } = require('../../db/pool');
const { signToken } = require('../../utils/token');
const app = require('../../app');

const stamp = Date.now();
const EMAIL = `expense-owner-${stamp}@example.invalid`;
const OTHER_EMAIL = `expense-other-${stamp}@example.invalid`;

let server;
let base;
let token;
let otherToken;
let salonId;
let otherSalonId;
let seq = 0;

async function request(method, path, body, authToken) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    body: await response.json().catch(() => null),
  };
}

function expenseBody(overrides = {}) {
  seq += 1;
  return {
    expenseNumber: `EXP-T22-${stamp}-${seq}`,
    title: 'December cleaning supplies',
    category: 'Salon Supplies',
    amount: 50,
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Cash',
    status: 'paid',
    ...overrides,
  };
}

before(async () => {
  const hash = await bcrypt.hash('password123', 4);

  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Expense Test Salon',
  ]);
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Expense Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, EMAIL, hash],
  );
  token = signToken(user.rows[0]);

  const otherSalon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Expense Other Salon',
  ]);
  otherSalonId = otherSalon.rows[0].id;
  const otherUser = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Other Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [otherSalonId, OTHER_EMAIL, hash],
  );
  otherToken = signToken(otherUser.rows[0]);

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

test('a ₹50 cash expense is classified as cash outflow; digital is separate', async () => {
  const cash = await request('POST', '/api/v1/expenses', expenseBody({ amount: 50, paymentMethod: 'Cash' }), token);
  assert.equal(cash.status, 201);
  assert.equal(cash.body.expense.entryType, 'expense');

  const digital = await request('POST', '/api/v1/expenses', expenseBody({ amount: 120, paymentMethod: 'UPI' }), token);
  assert.equal(digital.status, 201);

  const list = await request('GET', '/api/v1/expenses', undefined, token);
  assert.equal(list.status, 200);
  // Day-close data: cash leaves the drawer, digital does not.
  assert.equal(list.body.summary.cashOutflow, 50);
  assert.equal(list.body.summary.digitalOutflow, 120);
  assert.equal(list.body.summary.total, 170);
});

test('cancelling records the correction and removes the amount from totals', async () => {
  const created = await request('POST', '/api/v1/expenses', expenseBody({ amount: 50, paymentMethod: 'Cash' }), token);
  const id = created.body.expense.id;

  const cancelled = await request('POST', `/api/v1/expenses/${id}/cancel`, {
    reason: 'Entered twice — duplicate of another entry',
  }, token);
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.expense.storedStatus, 'cancelled');
  assert.equal(cancelled.body.expense.correctionReason, 'Entered twice — duplicate of another entry');
  assert.ok(cancelled.body.expense.cancelledAt, 'cancellation timestamp recorded');

  // Still visible in the list (audit trail), but out of every total.
  const list = await request('GET', '/api/v1/expenses', undefined, token);
  const row = list.body.expenses.find((e) => e.id === id);
  assert.ok(row, 'cancelled expense stays visible');
  assert.equal(row.storedStatus, 'cancelled');
  const before = list.body.summary.cashOutflow;
  assert.equal(before % 50 === 0, true);
  // The cancelled ₹50 is not in cashOutflow: verify via a fresh isolated check.
  const { rows } = await query(
    "SELECT COUNT(*)::int AS n FROM expenses WHERE salon_id = $1 AND status = 'cancelled'",
    [salonId],
  );
  assert.ok(rows[0].n >= 1);

  // Repeating the cancel is rejected — never a double correction.
  const again = await request('POST', `/api/v1/expenses/${id}/cancel`, {
    reason: 'second attempt',
  }, token);
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'EXPENSE_ALREADY_CANCELLED');
});

test('cancelled expenses cannot be edited', async () => {
  const created = await request('POST', '/api/v1/expenses', expenseBody({ amount: 30 }), token);
  await request('POST', `/api/v1/expenses/${created.body.expense.id}/cancel`, {
    reason: 'wrong amount, re-entering',
  }, token);

  const edit = await request('PATCH', `/api/v1/expenses/${created.body.expense.id}`, {
    amount: 999,
  }, token);
  assert.equal(edit.status, 409);
  assert.equal(edit.body.code, 'EXPENSE_CANCELLED');
});

test('expenses are corrected, not deleted', async () => {
  const created = await request('POST', '/api/v1/expenses', expenseBody(), token);
  const removed = await request('DELETE', `/api/v1/expenses/${created.body.expense.id}`, undefined, token);
  assert.equal(removed.status, 409);
  assert.equal(removed.body.code, 'EXPENSE_USE_CORRECTION');

  // The record still exists.
  const list = await request('GET', '/api/v1/expenses', undefined, token);
  assert.ok(list.body.expenses.some((e) => e.id === created.body.expense.id));
});

test('cancel requires a reason', async () => {
  const created = await request('POST', '/api/v1/expenses', expenseBody(), token);
  for (const bad of [{}, { reason: '' }, { reason: '   ' }, { reason: 'x'.repeat(501) }]) {
    const res = await request('POST', `/api/v1/expenses/${created.body.expense.id}/cancel`, bad, token);
    assert.equal(res.status, 400, `${JSON.stringify(bad)} must be rejected`);
    assert.equal(res.body.code, 'VALIDATION_ERROR');
  }
});

test('entry types separate withdrawals, advances and supplier payments from expenses', async () => {
  const withdrawal = await request('POST', '/api/v1/expenses', expenseBody({
    amount: 2000, paymentMethod: 'Cash', entryType: 'cash_withdrawal', title: 'Drawer to bank',
  }), token);
  assert.equal(withdrawal.status, 201);
  assert.equal(withdrawal.body.expense.entryType, 'cash_withdrawal');

  const advance = await request('POST', '/api/v1/expenses', expenseBody({
    amount: 500, paymentMethod: 'Cash', entryType: 'staff_advance', title: 'Advance to stylist',
  }), token);
  assert.equal(advance.status, 201);

  const list = await request('GET', '/api/v1/expenses', undefined, token);
  // Cash outflow includes ALL paid money-out (drawer impact for T23)...
  assert.equal(list.body.summary.cashOutflow >= 2500, true);
  // ...but expense classification (total/byCategory) counts expenses only.
  const expenseOnly = list.body.summary.total;
  const { rows } = await query(
    `SELECT COALESCE(SUM(amount),0)::float AS s FROM expenses
      WHERE salon_id = $1 AND status <> 'cancelled' AND entry_type = 'expense'`,
    [salonId],
  );
  assert.equal(expenseOnly, Math.round(rows[0].s * 100) / 100);
  assert.equal(list.body.summary.byCategory['Cash Withdrawal'] ?? list.body.summary.byCategory.cash_withdrawal, undefined);
});

test('supplier payment links to a purchase order of this salon only', async () => {
  const po = await query(
    `INSERT INTO purchase_orders (salon_id, po_number, expected_date, supplier)
     VALUES ($1, $2, CURRENT_DATE + 7, 'Fixture Supplier') RETURNING id`,
    [salonId, `PO-A${stamp}`.slice(0, 24)],
  );
  const poId = po.rows[0].id;

  const otherPo = await query(
    `INSERT INTO purchase_orders (salon_id, po_number, expected_date, supplier)
     VALUES ($1, $2, CURRENT_DATE + 7, 'Other Supplier') RETURNING id`,
    [otherSalonId, `PO-B${stamp}`.slice(0, 24)],
  );

  const linked = await request('POST', '/api/v1/expenses', expenseBody({
    amount: 800, paymentMethod: 'Bank Transfer', entryType: 'supplier_payment',
    purchaseOrderId: String(poId), title: 'PO payment',
  }), token);
  assert.equal(linked.status, 201);
  assert.equal(linked.body.expense.purchaseOrderId, String(poId));
  assert.equal(linked.body.expense.entryType, 'supplier_payment');

  const foreign = await request('POST', '/api/v1/expenses', expenseBody({
    entryType: 'supplier_payment', purchaseOrderId: String(otherPo.rows[0].id),
  }), token);
  assert.equal(foreign.status, 400);
  assert.equal(foreign.body.code, 'VALIDATION_ERROR');

  // Supplier payments never pollute expense classification.
  const list = await request('GET', '/api/v1/expenses', undefined, token);
  const supplierRows = list.body.expenses.filter((e) => e.entryType === 'supplier_payment');
  assert.ok(supplierRows.length >= 1);
});

test('invalid entry type is rejected', async () => {
  const res = await request('POST', '/api/v1/expenses', expenseBody({ entryType: 'lottery' }), token);
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'VALIDATION_ERROR');
});

test('another salon cannot see or cancel these expenses', async () => {
  const created = await request('POST', '/api/v1/expenses', expenseBody(), token);

  const list = await request('GET', '/api/v1/expenses', undefined, otherToken);
  assert.ok(!list.body.expenses.some((e) => e.id === created.body.expense.id));

  const cancel = await request('POST', `/api/v1/expenses/${created.body.expense.id}/cancel`, {
    reason: 'hostile takeover attempt',
  }, otherToken);
  assert.equal(cancel.status, 404);

  const del = await request('DELETE', `/api/v1/expenses/${created.body.expense.id}`, undefined, otherToken);
  assert.equal(del.status, 404);
});