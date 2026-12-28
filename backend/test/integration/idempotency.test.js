// T18 — duplicate-charge prevention: double-tap, retry and concurrent
// submissions with the same idempotency key must leave exactly one bill /
// one payment. Run against a disposable migrated database:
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
const EMAIL = `idem-owner-${stamp}@example.invalid`;

let server;
let base;
let token;
let salonId;
let service500;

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
  customerName: 'Idem Customer',
  services: [{ id: service500, quantity: 1 }],
  addons: [],
  discount: 0,
  notes: null,
  ...overrides,
});

async function billCount() {
  const { rows } = await query('SELECT COUNT(*)::int AS n FROM bills WHERE salon_id = $1', [salonId]);
  return rows[0].n;
}

before(async () => {
  const hash = await bcrypt.hash('password123', 4);
  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Idempotency Test Salon',
  ]);
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Idem Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, EMAIL, hash],
  );
  token = signToken(user.rows[0]);

  const svc = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes)
     VALUES ($1, 'Idem Hair Cut', 500, 30) RETURNING id`,
    [salonId],
  );
  service500 = svc.rows[0].id;

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

test('double-tapped create with the same key leaves exactly one bill', async () => {
  const key = `idem-create-${stamp}`;
  const first = await request('POST', '/api/v1/bills', billBody({ idempotency_key: key }), token);
  assert.equal(first.status, 201);

  const second = await request('POST', '/api/v1/bills', billBody({ idempotency_key: key }), token);
  assert.equal(second.status, 200);
  assert.equal(second.body.idempotentReplay, true);
  assert.equal(second.body.bill.id, first.body.bill.id, 'replay returns the original bill');

  assert.equal(await billCount(), 1, 'exactly one bill row exists');
});

test('different keys create separate bills', async () => {
  const before = await billCount();
  await request('POST', '/api/v1/bills', billBody({ idempotency_key: `idem-a-${stamp}` }), token);
  await request('POST', '/api/v1/bills', billBody({ idempotency_key: `idem-b-${stamp}` }), token);
  assert.equal(await billCount(), before + 2);
});

test('concurrent same-key creates leave exactly one bill', async () => {
  const before = await billCount();
  const key = `idem-race-${stamp}`;
  const results = await Promise.all([
    request('POST', '/api/v1/bills', billBody({ idempotency_key: key }), token),
    request('POST', '/api/v1/bills', billBody({ idempotency_key: key }), token),
  ]);
  const created = results.filter((r) => r.status === 201);
  const replayed = results.filter((r) => r.status === 200 && r.body.idempotentReplay);
  assert.equal(created.length, 1, 'exactly one 201 creation');
  assert.equal(replayed.length, 1, 'exactly one replay');
  assert.equal(created[0].body.bill.id, replayed[0].body.bill.id);
  assert.equal(await billCount(), before + 1, 'no extra rows');
});

test('double-tapped hold with the same key leaves exactly one draft', async () => {
  const key = `idem-hold-${stamp}`;
  const first = await request('POST', '/api/v1/bills/holds', billBody({ idempotency_key: key }), token);
  assert.equal(first.status, 201);
  const second = await request('POST', '/api/v1/bills/holds', billBody({ idempotency_key: key }), token);
  assert.equal(second.status, 200);
  assert.equal(second.body.idempotentReplay, true);
  assert.equal(second.body.bill.id, first.body.bill.id);

  const { rows } = await query(
    `SELECT COUNT(*)::int AS n FROM bills WHERE salon_id = $1 AND status = 'draft' AND idempotency_key = $2`,
    [salonId, key],
  );
  assert.equal(rows[0].n, 1);
});

test('retried payment with the same key is recorded once', async () => {
  const bill = await request('POST', '/api/v1/bills', billBody(), token);
  assert.equal(bill.status, 201);
  const billId = bill.body.bill.id;

  const key = `idem-pay-${stamp}`;
  const first = await request(
    'POST', `/api/v1/bills/${billId}/payments`,
    { method: 'upi', amount: 200, idempotency_key: key }, token,
  );
  assert.equal(first.status, 201);

  const second = await request(
    'POST', `/api/v1/bills/${billId}/payments`,
    { method: 'upi', amount: 200, idempotency_key: key }, token,
  );
  assert.equal(second.status, 200);
  assert.equal(second.body.idempotentReplay, true);
  assert.equal(second.body.payment.id, first.body.payment.id);

  const { rows } = await query(
    `SELECT COUNT(*)::int AS n FROM bill_payments WHERE bill_id = $1 AND idempotency_key = $2`,
    [billId, key],
  );
  assert.equal(rows[0].n, 1, 'the payment exists exactly once');
});

test('payments without a key are still allowed (unchanged behaviour)', async () => {
  const bill = await request('POST', '/api/v1/bills', billBody(), token);
  const res = await request(
    'POST', `/api/v1/bills/${bill.body.bill.id}/payments`,
    { method: 'cash', amount: 100 }, token,
  );
  assert.equal(res.status, 201);
});

test('oversized idempotency key is rejected', async () => {
  const res = await request(
    'POST', '/api/v1/bills',
    billBody({ idempotency_key: 'k'.repeat(256) }), token,
  );
  assert.equal(res.status, 400);
});