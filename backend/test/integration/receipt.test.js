// T20 — usable receipts: stable receipt numbers, immutable snapshot,
// reprint safety, payment/balance accuracy and salon isolation.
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
const EMAIL = `receipt-owner-${stamp}@example.invalid`;
const OTHER_EMAIL = `receipt-other-${stamp}@example.invalid`;

let server;
let base;
let token;
let otherToken;
let salonId;
let otherSalonId;
let service500;
let addon50;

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
  customerName: 'राम कुमार शर्मा', // long Hindi name — receipt readability fixture
  services: [{ id: service500, quantity: 1 }],
  addons: [{ id: addon50, quantity: 2 }],
  discount: 0,
  notes: null,
  ...overrides,
});

before(async () => {
  const hash = await bcrypt.hash('password123', 4);

  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Receipt Test Salon',
  ]);
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Receipt Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, EMAIL, hash],
  );
  token = signToken(user.rows[0]);
  await query(
    `INSERT INTO salon_settings (salon_id, invoice_prefix) VALUES ($1, 'RT')
     ON CONFLICT (salon_id) DO UPDATE SET invoice_prefix = 'RT'`,
    [salonId],
  );

  const otherSalon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Receipt Other Salon',
  ]);
  otherSalonId = otherSalon.rows[0].id;
  const otherUser = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Other Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [otherSalonId, OTHER_EMAIL, hash],
  );
  otherToken = signToken(otherUser.rows[0]);

  const svc = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes)
     VALUES ($1, 'Receipt Hair Cut', 500, 30) RETURNING id`,
    [salonId],
  );
  service500 = svc.rows[0].id;
  const addon = await query(
    `INSERT INTO service_addons (salon_id, name, price) VALUES ($1, 'Receipt Beard Addon', 50) RETURNING id`,
    [salonId],
  );
  addon50 = addon.rows[0].id;

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

test('issued bills get stable, sequential, prefixed receipt numbers', async () => {
  const first = await request('POST', '/api/v1/bills', billBody(), token);
  assert.equal(first.status, 201);
  assert.equal(first.body.bill.receiptNumber, 'RT-000001');

  const second = await request('POST', '/api/v1/bills', billBody(), token);
  assert.equal(second.status, 201);
  assert.equal(second.body.bill.receiptNumber, 'RT-000002');
});

test('held bills have no receipt number until finalized', async () => {
  const held = await request('POST', '/api/v1/bills/holds', billBody(), token);
  assert.equal(held.status, 201);
  assert.equal(held.body.bill.receiptNumber, null);
  assert.equal(held.body.bill.status, 'draft');

  const draftReceipt = await request('GET', `/api/v1/bills/${held.body.bill.id}/receipt`, undefined, token);
  assert.equal(draftReceipt.status, 409);
  assert.equal(draftReceipt.body.code, 'BILL_NOT_FINAL');

  const finalized = await request('POST', `/api/v1/bills/${held.body.bill.id}/finalize`, undefined, token);
  assert.equal(finalized.status, 200);
  assert.match(finalized.body.bill.receiptNumber, /^RT-\d{6}$/);
});

test('receipt snapshot is immutable: reprinting returns identical data', async () => {
  const bill = await request('POST', '/api/v1/bills', billBody(), token);
  const billId = bill.body.bill.id;

  const first = await request('GET', `/api/v1/bills/${billId}/receipt`, undefined, token);
  assert.equal(first.status, 200);
  const second = await request('GET', `/api/v1/bills/${billId}/receipt`, undefined, token);
  assert.equal(second.status, 200);
  assert.deepEqual(second.body.receipt, first.body.receipt, 'reprint = identical snapshot');

  // Reading the receipt changed nothing about the sale.
  const { rows } = await query('SELECT status, total FROM bills WHERE id = $1', [billId]);
  assert.equal(rows[0].status, 'final');
  assert.equal(Number(rows[0].total), 600);
});

test('receipt shows items at issued prices, tax, payments and balance', async () => {
  const bill = await request('POST', '/api/v1/bills', billBody(), token);
  const billId = bill.body.bill.id;

  // ₹500 service + 2 × ₹50 addon = ₹600.
  const before = await request('GET', `/api/v1/bills/${billId}/receipt`, undefined, token);
  assert.equal(before.body.receipt.total, 600);
  assert.equal(before.body.receipt.items.length, 2);
  assert.equal(before.body.receipt.balanceDue, 600);
  assert.equal(before.body.receipt.customerName, 'राम कुमार शर्मा');

  // A confirmed cash payment reduces the balance on the receipt.
  await request('POST', `/api/v1/bills/${billId}/payments`, {
    method: 'cash', amount: 400,
  }, token);

  const after = await request('GET', `/api/v1/bills/${billId}/receipt`, undefined, token);
  assert.equal(after.body.receipt.payments.length, 1);
  assert.equal(after.body.receipt.payments[0].status, 'confirmed');
  assert.equal(after.body.receipt.confirmedTotal, 400);
  assert.equal(after.body.receipt.balanceDue, 200);
  assert.equal(after.body.receipt.total, 600, 'sale total never changes');
});

test('concurrent bills receive distinct receipt numbers', async () => {
  const results = await Promise.all([
    request('POST', '/api/v1/bills', billBody(), token),
    request('POST', '/api/v1/bills', billBody(), token),
  ]);
  for (const r of results) assert.equal(r.status, 201);
  const numbers = results.map((r) => r.body.bill.receiptNumber);
  assert.equal(new Set(numbers).size, 2, `distinct numbers, got ${numbers.join(', ')}`);
});

test('another salon cannot read the receipt (404, no data)', async () => {
  const bill = await request('POST', '/api/v1/bills', billBody(), token);
  const res = await request('GET', `/api/v1/bills/${bill.body.bill.id}/receipt`, undefined, otherToken);
  assert.equal(res.status, 404);
  assert.equal(res.body.receipt, undefined);
});

test('receipts exclude the customer phone (privacy default)', async () => {
  const bill = await request('POST', '/api/v1/bills', billBody({ customerPhone: '9876543210' }), token);
  const res = await request('GET', `/api/v1/bills/${bill.body.bill.id}/receipt`, undefined, token);
  assert.equal(res.status, 200);
  const serialized = JSON.stringify(res.body.receipt);
  assert.ok(!serialized.includes('9876543210'), 'customer phone must not appear on the receipt');
});