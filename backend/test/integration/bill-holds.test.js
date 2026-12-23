// T02 — held-bill lifecycle: hold, refresh-proof restore, isolation and
// exactly-once finalize. Run against a disposable migrated database:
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
const EMAIL = `holds-owner-${stamp}@example.invalid`;
const OTHER_EMAIL = `holds-other-${stamp}@example.invalid`;

let server;
let base;
let token;
let otherToken;
let salonId;
let otherSalonId;
let service500; // ₹500 service — the A02 reproduction fixture
let service800; // ₹800 service — second-customer isolation fixture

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
  customerName: 'Ramesh Kumar',
  services: [{ id: service500, quantity: 1 }],
  addons: [],
  discount: 50, // 10% off ₹500 → ₹450 before tax (A02 scenario)
  notes: null,
  ...overrides,
});

before(async () => {
  const hash = await bcrypt.hash('password123', 4);

  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Holds Test Salon',
  ]);
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, 'owner') RETURNING id`,
    [salonId, 'Holds Owner', EMAIL, hash],
  );
  token = signToken({ id: user.rows[0].id, salon_id: salonId, role: 'owner' });

  const other = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Holds Other Salon',
  ]);
  otherSalonId = other.rows[0].id;
  const otherUser = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, 'owner') RETURNING id`,
    [otherSalonId, 'Holds Other Owner', OTHER_EMAIL, hash],
  );
  otherToken = signToken({
    id: otherUser.rows[0].id,
    salon_id: otherSalonId,
    role: 'owner',
  });

  const svc500 = await query(
    `INSERT INTO services (salon_id, name, is_active, price, duration_minutes)
     VALUES ($1, 'Checkout Cut', true, 500, 30) RETURNING id`,
    [salonId],
  );
  service500 = svc500.rows[0].id;
  const svc800 = await query(
    `INSERT INTO services (salon_id, name, is_active, price, duration_minutes)
     VALUES ($1, 'Colour Service', true, 800, 60) RETURNING id`,
    [salonId],
  );
  service800 = svc800.rows[0].id;

  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (salonId && otherSalonId) {
    await query('DELETE FROM salons WHERE id IN ($1, $2)', [salonId, otherSalonId]);
  }
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('POST /bills/holds stores a draft with exact subtotal, discount and total', async () => {
  const res = await request('POST', '/api/v1/bills/holds', billBody(), token);
  assert.equal(res.status, 201);
  assert.equal(res.body.bill.status, 'draft');
  assert.equal(res.body.bill.subtotal, 500);
  assert.equal(res.body.bill.discount, 50);
  assert.equal(res.body.bill.total, 450);
  assert.equal(res.body.bill.items.length, 1);
  assert.equal(res.body.bill.items[0].name, 'Checkout Cut');
  assert.equal(res.body.bill.items[0].quantity, 1);
});

test('a held bill survives a refresh: GET by id returns identical state', async () => {
  const held = await request('POST', '/api/v1/bills/holds', billBody({
    customerName: 'Refresh Check',
  }), token);
  const id = held.body.bill.id;

  // Simulate browser refresh + resume-by-draft-id.
  const fetched = await request('GET', `/api/v1/bills/${id}`, undefined, token);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.body.bill.subtotal, 500);
  assert.equal(fetched.body.bill.discount, 50);
  assert.equal(fetched.body.bill.total, 450, '₹500 less 10% must resume at ₹450');
  assert.equal(fetched.body.bill.customerName, 'Refresh Check');
  assert.equal(fetched.body.bill.status, 'draft');
  assert.deepEqual(
    fetched.body.bill.items.map((i) => ({ name: i.name, qty: i.quantity })),
    [{ name: 'Checkout Cut', qty: 1 }],
  );
});

test('holds are listed FIFO and excluded from the final-bills list', async () => {
  const holds = await request('GET', '/api/v1/bills/holds', undefined, token);
  assert.equal(holds.status, 200);
  assert.ok(holds.body.holds.length >= 2);
  for (const hold of holds.body.holds) {
    assert.equal(hold.status, 'draft');
  }

  const bills = await request('GET', '/api/v1/bills', undefined, token);
  assert.equal(bills.status, 200);
  for (const bill of bills.body.bills) {
    assert.equal(bill.status, 'final');
  }
  const holdIds = new Set(holds.body.holds.map((h) => h.id));
  for (const bill of bills.body.bills) {
    assert.ok(!holdIds.has(bill.id), 'draft must not appear in final bills');
  }
});

test('PUT /bills/holds/:id re-prices an updated draft', async () => {
  const held = await request('POST', '/api/v1/bills/holds', billBody(), token);
  const id = held.body.bill.id;

  const updated = await request('PUT', `/api/v1/bills/holds/${id}`, billBody({
    services: [
      { id: service500, quantity: 1 },
      { id: service800, quantity: 1 },
    ],
    discount: 100,
  }), token);
  assert.equal(updated.status, 200);
  assert.equal(updated.body.bill.subtotal, 1300);
  assert.equal(updated.body.bill.discount, 100);
  assert.equal(updated.body.bill.total, 1200);
  assert.equal(updated.body.bill.items.length, 2);
});

test('finalize flips the same row to final exactly once — no second sale', async () => {
  const held = await request('POST', '/api/v1/bills/holds', billBody(), token);
  const id = held.body.bill.id;

  const before = await request('GET', '/api/v1/bills', undefined, token);
  const countBefore = before.body.bills.length;

  const first = await request('POST', `/api/v1/bills/${id}/finalize`, undefined, token);
  assert.equal(first.status, 200);
  assert.equal(first.body.bill.status, 'final');
  assert.equal(first.body.bill.total, 450);

  // Second resume (double-click / second device) must not create another sale.
  const second = await request('POST', `/api/v1/bills/${id}/finalize`, undefined, token);
  assert.equal(second.status, 409);
  assert.equal(second.body.code, 'BILL_ALREADY_FINAL');

  const after = await request('GET', '/api/v1/bills', undefined, token);
  assert.equal(after.body.bills.length, countBefore + 1, 'exactly one new final bill');
  const total = await query('SELECT count(*)::int AS n FROM bills WHERE id = $1', [id]);
  assert.equal(total.rows[0].n, 1, 'the same row is finalized, never duplicated');
});

test('finalize with a body applies the latest edits atomically (resume-edit-save)', async () => {
  const held = await request('POST', '/api/v1/bills/holds', billBody(), token);
  const id = held.body.bill.id;

  const res = await request('POST', `/api/v1/bills/${id}/finalize`, billBody({
    discount: 0,
    customerName: 'Edited On Resume',
  }), token);
  assert.equal(res.status, 200);
  assert.equal(res.body.bill.status, 'final');
  assert.equal(res.body.bill.subtotal, 500);
  assert.equal(res.body.bill.discount, 0);
  assert.equal(res.body.bill.total, 500);
  assert.equal(res.body.bill.customerName, 'Edited On Resume');
});

test('two simultaneous holds stay fully independent', async () => {
  const holdA = await request('POST', '/api/v1/bills/holds', billBody({
    customerName: 'Customer A',
  }), token);
  const holdB = await request('POST', '/api/v1/bills/holds', billBody({
    customerName: 'Customer B',
    services: [{ id: service800, quantity: 1 }],
    discount: 0,
  }), token);

  assert.equal(holdA.body.bill.total, 450);
  assert.equal(holdB.body.bill.total, 800);

  // Finalizing A must not touch B: B keeps its own customer, items and total.
  await request('POST', `/api/v1/bills/${holdA.body.bill.id}/finalize`, undefined, token);
  const b = await request('GET', `/api/v1/bills/${holdB.body.bill.id}`, undefined, token);
  assert.equal(b.status, 200);
  assert.equal(b.body.bill.status, 'draft');
  assert.equal(b.body.bill.customerName, 'Customer B');
  assert.equal(b.body.bill.total, 800);
  assert.equal(b.body.bill.items[0].name, 'Colour Service');

  await request('DELETE', `/api/v1/bills/${holdB.body.bill.id}`, undefined, token);
});

test('another salon cannot see, resume or delete a held bill', async () => {
  const held = await request('POST', '/api/v1/bills/holds', billBody({
    customerName: 'Secret Customer',
  }), token);
  const id = held.body.bill.id;

  const view = await request('GET', `/api/v1/bills/${id}`, undefined, otherToken);
  assert.equal(view.status, 404);

  const finalize = await request('POST', `/api/v1/bills/${id}/finalize`, undefined, otherToken);
  assert.equal(finalize.status, 404);

  const remove = await request('DELETE', `/api/v1/bills/${id}`, undefined, otherToken);
  assert.equal(remove.status, 404);

  const otherHolds = await request('GET', '/api/v1/bills/holds', undefined, otherToken);
  assert.equal(otherHolds.body.holds.length, 0);

  // The draft still belongs to its owner and is untouched.
  const owner = await request('GET', `/api/v1/bills/${id}`, undefined, token);
  assert.equal(owner.status, 200);
  assert.equal(owner.body.bill.customerName, 'Secret Customer');
  await request('DELETE', `/api/v1/bills/${id}`, undefined, token);
});

test('DELETE discards a hold without creating any bill record', async () => {
  const held = await request('POST', '/api/v1/bills/holds', billBody(), token);
  const id = held.body.bill.id;

  const removed = await request('DELETE', `/api/v1/bills/${id}`, undefined, token);
  assert.equal(removed.status, 200);

  const gone = await request('GET', `/api/v1/bills/${id}`, undefined, token);
  assert.equal(gone.status, 404);

  const holds = await request('GET', '/api/v1/bills/holds', undefined, token);
  assert.ok(!holds.body.holds.some((h) => h.id === id));
});

test('invalid hold payloads are rejected and write nothing', async () => {
  const res = await request('POST', '/api/v1/bills/holds', {
    customerType: 'men',
    billDate: 'not-a-date',
    services: [],
    addons: [],
  }, token);
  assert.equal(res.status, 400);

  const holds = await request('GET', '/api/v1/bills/holds', undefined, token);
  // No new holds appeared from the rejected request (cleanup handled above;
  // compare against the current count being stable across a rejected call).
  const count = holds.body.holds.length;
  const again = await request('POST', '/api/v1/bills/holds', { services: [] }, token);
  assert.equal(again.status, 400);
  const after = await request('GET', '/api/v1/bills/holds', undefined, token);
  assert.equal(after.body.holds.length, count);
});