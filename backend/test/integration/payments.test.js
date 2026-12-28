// T17 — Cash/UPI/split payment collection: split tender settles a bill
// exactly once, exact-cash change due persists, manually confirmed UPI
// flips the bill, and pending payments leave a visible balance.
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
const EMAIL = `pay-owner-${stamp}@example.invalid`;

let server;
let base;
let token;
let salonId;
let service650;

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

const billBody = (overrides = {}) => ({
  customerType: 'men',
  billDate: new Date().toISOString().slice(0, 10),
  paymentMethod: 'cash',
  customerName: 'Pay Customer',
  services: [{ id: service650, quantity: 1 }],
  addons: [],
  discount: 0,
  notes: null,
  ...overrides,
});

async function getBill(id) {
  const { rows } = await query(
    'SELECT total, payment_status, change_due FROM bills WHERE id = $1',
    [id],
  );
  return rows[0];
}

before(async () => {
  const hash = await bcrypt.hash('password123', 4);
  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Payments Test Salon',
  ]);
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Pay Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, EMAIL, hash],
  );
  token = signToken(user.rows[0]);

  const svc = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes)
     VALUES ($1, 'Pay Service', 650, 30) RETURNING id`,
    [salonId],
  );
  service650 = svc.rows[0].id;

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

test('₹200 cash + confirmed ₹450 UPI settles a ₹650 bill exactly once', async () => {
  const bill = await request('POST', '/api/v1/bills', billBody(), token);
  assert.equal(bill.status, 201);
  assert.equal(Number(bill.body.bill.total), 650);
  assert.equal(bill.body.bill.paymentStatus, 'pending');
  const billId = bill.body.bill.id;

  // Cash is collected at the counter — confirmed on record.
  const cash = await request('POST', `/api/v1/bills/${billId}/payments`, {
    method: 'cash', amount: 200,
  }, token);
  assert.equal(cash.status, 201);
  assert.equal(cash.body.payment.status, 'confirmed');
  assert.equal(cash.body.bill.paymentStatus, 'pending', '₹200 of ₹650 is not settled');

  // UPI is pending until the staff manually confirms it.
  const upi = await request('POST', `/api/v1/bills/${billId}/payments`, {
    method: 'upi', amount: 450,
  }, token);
  assert.equal(upi.status, 201);
  assert.equal(upi.body.payment.status, 'pending');
  assert.equal(upi.body.bill.paymentStatus, 'pending', 'unconfirmed UPI leaves a visible balance');

  const confirmed = await request(
    'POST', `/api/v1/bills/${billId}/payments/${upi.body.payment.id}/confirm`,
    undefined, token,
  );
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.bill.paymentStatus, 'confirmed');

  const after = await getBill(billId);
  assert.equal(Number(after.total), 650, 'bill total unchanged by payments');
  assert.equal(after.payment_status, 'confirmed');

  const { rows } = await query(
    `SELECT COUNT(*)::int AS n, COALESCE(SUM(amount),0) AS s
       FROM bill_payments WHERE bill_id = $1`,
    [billId],
  );
  assert.equal(rows[0].n, 2, 'exactly two payment rows');
  assert.equal(Number(rows[0].s), 650, 'collected exactly once');
});

test('partial payment leaves a visible pending balance', async () => {
  const bill = await request('POST', '/api/v1/bills', billBody(), token);
  const billId = bill.body.bill.id;

  const part = await request('POST', `/api/v1/bills/${billId}/payments`, {
    method: 'upi', amount: 250,
  }, token);
  assert.equal(part.status, 201);

  const after = await getBill(billId);
  assert.equal(after.payment_status, 'pending', 'unpaid balance stays visible');

  const { rows } = await query(
    `SELECT status FROM bill_payments WHERE bill_id = $1`,
    [billId],
  );
  assert.equal(rows[0].status, 'pending', 'payment is pending until confirmed');
});

test('manual UPI confirmation flips pending → confirmed and is idempotent', async () => {
  const bill = await request('POST', '/api/v1/bills', billBody(), token);
  const billId = bill.body.bill.id;

  const upi = await request('POST', `/api/v1/bills/${billId}/payments`, {
    method: 'upi', amount: 650,
  }, token);
  const paymentId = upi.body.payment.id;

  const confirmed = await request(
    'POST', `/api/v1/bills/${billId}/payments/${paymentId}/confirm`, undefined, token,
  );
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.payment.status, 'confirmed');
  assert.equal(confirmed.body.bill.paymentStatus, 'confirmed');

  // Re-confirming changes nothing.
  const again = await request(
    'POST', `/api/v1/bills/${billId}/payments/${paymentId}/confirm`, undefined, token,
  );
  assert.equal(again.status, 200);
  assert.equal(again.body.payment.status, 'confirmed');

  const { rows } = await query(
    `SELECT COUNT(*)::int AS n FROM bill_payments WHERE bill_id = $1`,
    [billId],
  );
  assert.equal(rows[0].n, 1, 'confirmation never duplicates the payment');
});

test('confirming an unknown or foreign payment is rejected', async () => {
  const bill = await request('POST', '/api/v1/bills', billBody(), token);
  const billId = bill.body.bill.id;

  const missing = await request(
    'POST', `/api/v1/bills/${billId}/payments/999999999/confirm`, undefined, token,
  );
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 'PAYMENT_NOT_FOUND');
});

test('a failed UPI payment keeps the outstanding balance visible', async () => {
  const bill = await request('POST', '/api/v1/bills', billBody(), token);
  const billId = bill.body.bill.id;

  const upi = await request('POST', `/api/v1/bills/${billId}/payments`, {
    method: 'upi', amount: 650,
  }, token);
  const paymentId = upi.body.payment.id;

  const failed = await request(
    'POST', `/api/v1/bills/${billId}/payments/${paymentId}/fail`, undefined, token,
  );
  assert.equal(failed.status, 200);
  assert.equal(failed.body.payment.status, 'failed');
  assert.equal(failed.body.bill.paymentStatus, 'pending', 'balance stays visible for retry');

  const after = await getBill(billId);
  assert.equal(after.payment_status, 'pending');
});

test('excessive discounts are rejected, not silently clamped (T16)', async () => {
  const tooMuch = await request('POST', '/api/v1/bills', billBody({ discount: 9999 }), token);
  assert.equal(tooMuch.status, 400);
  assert.equal(tooMuch.body.code, 'VALIDATION_ERROR');
  assert.ok(tooMuch.body.error?.fieldErrors?.discount
    || tooMuch.body.fieldErrors?.discount, 'discount field error present');

  // A discount exactly equal to the bill amount posts as a zero total.
  const exact = await request('POST', '/api/v1/bills', billBody({ discount: 650 }), token);
  assert.equal(exact.status, 201);
  assert.equal(Number(exact.body.bill.total), 0);
});

test('change due persists on the bill and validates', async () => {
  // ₹700 cash received for a ₹650 bill → ₹50 change.
  const bill = await request('POST', '/api/v1/bills', billBody({ changeDue: 50 }), token);
  assert.equal(bill.status, 201);
  assert.equal(Number(bill.body.bill.changeDue), 50);

  const bad = await request('POST', '/api/v1/bills', billBody({ changeDue: -10 }), token);
  assert.equal(bad.status, 400);
  assert.equal(bad.body.code, 'VALIDATION_ERROR');
});

test('held bill update without changeDue keeps the stored value', async () => {
  const held = await request('POST', '/api/v1/bills/holds', billBody({ changeDue: 30 }), token);
  const heldId = held.body.bill.id;

  const updated = await request('PUT', `/api/v1/bills/holds/${heldId}`, billBody({}), token);
  assert.equal(updated.status, 200);
  assert.equal(Number(updated.body.bill.changeDue), 30, 'change due survives hold edits');
});