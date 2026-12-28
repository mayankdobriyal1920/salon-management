// T21 — linked refunds: draft cancellation separated from issued-sale
// reversal, authorised partial/full refunds with reason, excess and repeated
// refunds rejected, pending refunds visible until resolved, and the
// acceptance scenario (₹200 refunded on ₹650 → ₹450 net).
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
const EMAIL = `refund-owner-${stamp}@example.invalid`;
const RECEPTION_EMAIL = `refund-recep-${stamp}@example.invalid`;
const OTHER_EMAIL = `refund-other-${stamp}@example.invalid`;

let server;
let base;
let token;
let receptionToken;
let otherToken;
let salonId;
let otherSalonId;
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
  customerName: 'Refund Customer',
  services: [{ id: service650, quantity: 1 }],
  addons: [],
  discount: 0,
  notes: null,
  ...overrides,
});

async function makeBill(overrides) {
  const res = await request('POST', '/api/v1/bills', billBody(overrides), token);
  assert.equal(res.status, 201);
  return res.body.bill;
}

before(async () => {
  const hash = await bcrypt.hash('password123', 4);

  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Refund Test Salon',
  ]);
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Refund Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, EMAIL, hash],
  );
  token = signToken(user.rows[0]);
  const reception = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Refund Reception', $2, $3, 'receptionist') RETURNING id, salon_id, role`,
    [salonId, RECEPTION_EMAIL, hash],
  );
  receptionToken = signToken(reception.rows[0]);

  const otherSalon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Refund Other Salon',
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
     VALUES ($1, 'Refund Service', 650, 30) RETURNING id`,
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

test('acceptance: ₹200 refund on a ₹650 bill leaves ₹450 net', async () => {
  const bill = await makeBill();

  const requested = await request('POST', `/api/v1/bills/${bill.id}/refunds`, {
    amount: 200,
    reason: 'Customer returned unopened product — goodwill adjustment',
    method: 'cash',
  }, token);
  assert.equal(requested.status, 201);
  assert.equal(requested.body.refund.status, 'pending');
  const refundId = requested.body.refund.id;

  // Pending refund is visible and already reserved.
  const during = await request('GET', `/api/v1/bills/${bill.id}/refunds`, undefined, token);
  assert.equal(during.status, 200);
  assert.equal(during.body.summary.pendingTotal, 200);
  assert.equal(during.body.summary.refundedTotal, 0);
  assert.equal(during.body.summary.netTotal, 650);
  assert.equal(during.body.refunds[0].status, 'pending');

  const resolved = await request('POST', `/api/v1/bills/${bill.id}/refunds/${refundId}/resolve`, {
    action: 'completed',
    note: 'Cash returned at counter',
  }, token);
  assert.equal(resolved.status, 200);
  assert.equal(resolved.body.refund.status, 'completed');
  assert.equal(resolved.body.summary.refundedTotal, 200);
  assert.equal(resolved.body.summary.netTotal, 450, '₹450 net after ₹200 refund');

  // The sale itself is untouched: one bill, original total, history intact.
  const { rows } = await query('SELECT total, status FROM bills WHERE id = $1', [bill.id]);
  assert.equal(Number(rows[0].total), 650);
  assert.equal(rows[0].status, 'final');
});

test('full refund marks the bill refunded; net goes to zero', async () => {
  const bill = await makeBill();
  const requested = await request('POST', `/api/v1/bills/${bill.id}/refunds`, {
    amount: 650, reason: 'Wrong service charged in full',
  }, token);
  assert.equal(requested.status, 201);

  const resolved = await request(
    'POST', `/api/v1/bills/${bill.id}/refunds/${requested.body.refund.id}/resolve`,
    { action: 'completed' }, token,
  );
  assert.equal(resolved.body.summary.netTotal, 0);

  const { rows } = await query('SELECT payment_status FROM bills WHERE id = $1', [bill.id]);
  assert.equal(rows[0].payment_status, 'refunded');
});

test('excess refunds are rejected, including against pending reservations', async () => {
  const bill = await makeBill();

  // Reserve ₹500 as pending.
  const first = await request('POST', `/api/v1/bills/${bill.id}/refunds`, {
    amount: 500, reason: 'Partial refund requested',
  }, token);
  assert.equal(first.status, 201);

  // ₹300 more would exceed the ₹150 refundable — rejected.
  const excess = await request('POST', `/api/v1/bills/${bill.id}/refunds`, {
    amount: 300, reason: 'Another adjustment',
  }, token);
  assert.equal(excess.status, 409);
  assert.equal(excess.body.code, 'REFUND_EXCEEDS_REMAINING');

  // ₹150 exactly fits — accepted.
  const fits = await request('POST', `/api/v1/bills/${bill.id}/refunds`, {
    amount: 150, reason: 'Remaining adjustment',
  }, token);
  assert.equal(fits.status, 201);

  // Anything at all now is excess.
  const after = await request('POST', `/api/v1/bills/${bill.id}/refunds`, {
    amount: 1, reason: 'One rupee more',
  }, token);
  assert.equal(after.status, 409);
});

test('repeated resolution of the same refund is rejected (no double payout)', async () => {
  const bill = await makeBill();
  const requested = await request('POST', `/api/v1/bills/${bill.id}/refunds`, {
    amount: 100, reason: 'Duplicate-resolution fixture',
  }, token);
  const refundId = requested.body.refund.id;

  const first = await request('POST', `/api/v1/bills/${bill.id}/refunds/${refundId}/resolve`, {
    action: 'completed',
  }, token);
  assert.equal(first.status, 200);

  const again = await request('POST', `/api/v1/bills/${bill.id}/refunds/${refundId}/resolve`, {
    action: 'completed',
  }, token);
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'REFUND_ALREADY_RESOLVED');

  // Rejecting an already-completed refund is also rejected.
  const reject = await request('POST', `/api/v1/bills/${bill.id}/refunds/${refundId}/resolve`, {
    action: 'rejected',
  }, token);
  assert.equal(reject.status, 409);
});

test('rejected refunds stay visible but change no money', async () => {
  const bill = await makeBill();
  const requested = await request('POST', `/api/v1/bills/${bill.id}/refunds`, {
    amount: 200, reason: 'Should be declined',
  }, token);
  const refundId = requested.body.refund.id;

  const rejected = await request('POST', `/api/v1/bills/${bill.id}/refunds/${refundId}/resolve`, {
    action: 'rejected', note: 'Policy does not allow this adjustment',
  }, token);
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.refund.status, 'rejected');
  assert.equal(rejected.body.summary.refundedTotal, 0);
  assert.equal(rejected.body.summary.netTotal, 650);

  // The rejection is still in the ledger (visible history).
  const list = await request('GET', `/api/v1/bills/${bill.id}/refunds`, undefined, token);
  assert.equal(list.body.refunds.length, 1);
  assert.equal(list.body.refunds[0].status, 'rejected');
  assert.equal(list.body.refunds[0].resolutionNote, 'Policy does not allow this adjustment');

  // The reserved amount is released: a fresh ₹650 refund can be requested.
  const fresh = await request('POST', `/api/v1/bills/${bill.id}/refunds`, {
    amount: 650, reason: 'Full refund after rejection',
  }, token);
  assert.equal(fresh.status, 201);
});

test('issued sales cannot be deleted — drafts still can', async () => {
  const bill = await makeBill();
  const deleteFinal = await request('DELETE', `/api/v1/bills/${bill.id}`, undefined, token);
  assert.equal(deleteFinal.status, 409);
  assert.equal(deleteFinal.body.code, 'BILL_FINAL_USE_REFUNDS');

  // The bill still exists — records intact.
  const still = await request('GET', `/api/v1/bills/${bill.id}`, undefined, token);
  assert.equal(still.status, 200);

  // Drafts remain discards (cancellation, not reversal).
  const held = await request('POST', '/api/v1/bills/holds', billBody(), token);
  const deleteDraft = await request('DELETE', `/api/v1/bills/${held.body.bill.id}`, undefined, token);
  assert.equal(deleteDraft.status, 200);
});

test('refunds on a draft are rejected — discard it instead', async () => {
  const held = await request('POST', '/api/v1/bills/holds', billBody(), token);
  const res = await request('POST', `/api/v1/bills/${held.body.bill.id}/refunds`, {
    amount: 10, reason: 'Refund a draft',
  }, token);
  assert.equal(res.status, 409);
  assert.equal(res.body.code, 'BILL_NOT_FINAL');
  await request('DELETE', `/api/v1/bills/${held.body.bill.id}`, undefined, token);
});

test('refund input is validated (amount, reason, method)', async () => {
  const bill = await makeBill();

  for (const bad of [
    { amount: 0, reason: 'zero' },
    { amount: -50, reason: 'negative' },
    { amount: 'abc', reason: 'not a number' },
    { amount: 10.999, reason: 'sub-paise' },
    { amount: 10 },                       // missing reason
    { amount: 10, reason: '   ' },        // blank reason
    { amount: 10, reason: 'x'.repeat(501) },
    { amount: 10, reason: 'bad method', method: 'bitcoin' },
  ]) {
    const res = await request('POST', `/api/v1/bills/${bill.id}/refunds`, bad, token);
    assert.equal(res.status, 400, `${JSON.stringify(bad)} must be rejected`);
    assert.equal(res.body.code, 'VALIDATION_ERROR');
  }
});

test('refunds require owner-level authorisation', async () => {
  const bill = await makeBill();

  // Receptionist can SEE refunds (bills group) but cannot create/resolve.
  const canRead = await request('GET', `/api/v1/bills/${bill.id}/refunds`, undefined, receptionToken);
  assert.equal(canRead.status, 200);

  const create = await request('POST', `/api/v1/bills/${bill.id}/refunds`, {
    amount: 10, reason: 'receptionist attempt',
  }, receptionToken);
  assert.equal(create.status, 403);
  assert.equal(create.body.code, 'FORBIDDEN');

  const requested = await request('POST', `/api/v1/bills/${bill.id}/refunds`, {
    amount: 10, reason: 'owner fixture',
  }, token);
  const resolve = await request(
    'POST', `/api/v1/bills/${bill.id}/refunds/${requested.body.refund.id}/resolve`,
    { action: 'completed' }, receptionToken,
  );
  assert.equal(resolve.status, 403);
});

test('another salon cannot see or touch the refunds (404, no data)', async () => {
  const bill = await makeBill();
  const requested = await request('POST', `/api/v1/bills/${bill.id}/refunds`, {
    amount: 10, reason: 'isolation fixture',
  }, token);

  const list = await request('GET', `/api/v1/bills/${bill.id}/refunds`, undefined, otherToken);
  assert.equal(list.status, 404);

  const resolve = await request(
    'POST', `/api/v1/bills/${bill.id}/refunds/${requested.body.refund.id}/resolve`,
    { action: 'completed' }, otherToken,
  );
  assert.equal(resolve.status, 404);

  // Unknown refund id within the right bill.
  const missing = await request(
    'POST', `/api/v1/bills/${bill.id}/refunds/999999999/resolve`,
    { action: 'completed' }, token,
  );
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 'REFUND_NOT_FOUND');
});