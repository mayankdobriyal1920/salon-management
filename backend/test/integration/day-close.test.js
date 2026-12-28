// T23 — close the day with a cash count. Implements the E03 reconciliation
// scenario (adapted: bills carry services/add-ons only — retail product
// lines land with T24/T25, so the ₹200 "product" is a service and the
// product return is a cash refund):
//   opening ₹1,000 · ₹500 cut −10% + ₹200 service = ₹650 billed (tax off)
//   ₹200 cash + ₹450 confirmed UPI · ₹50 cash expense · ₹200 cash refund
//   expected drawer ₹950 · counting ₹940 → ₹10 shortage.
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
const EMAIL = `close-owner-${stamp}@example.invalid`;
const RECEPTION_EMAIL = `close-recep-${stamp}@example.invalid`;
const OTHER_EMAIL = `close-other-${stamp}@example.invalid`;

let server;
let base;
let token;
let receptionToken;
let otherToken;
let salonId;
let otherSalonId;
let service500;
let service200;
let today;   // business day in Asia/Kolkata
let tomorrow;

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

function billBody(overrides = {}) {
  return {
    customerType: 'men',
    billDate: today,
    paymentMethod: 'cash',
    customerName: 'Close Customer',
    services: [
      { id: service500, quantity: 1 },
      { id: service200, quantity: 1 },
    ],
    addons: [],
    discount: 50, // ₹700 − ₹50 = ₹650 billed (E03)
    notes: null,
    ...overrides,
  };
}

before(async () => {
  const hash = await bcrypt.hash('password123', 4);

  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Day Close Test Salon',
  ]);
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Close Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, EMAIL, hash],
  );
  token = signToken(user.rows[0]);
  const reception = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Close Reception', $2, $3, 'receptionist') RETURNING id, salon_id, role`,
    [salonId, RECEPTION_EMAIL, hash],
  );
  receptionToken = signToken(reception.rows[0]);

  const otherSalon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Day Close Other Salon',
  ]);
  otherSalonId = otherSalon.rows[0].id;
  const otherUser = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Other Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [otherSalonId, OTHER_EMAIL, hash],
  );
  otherToken = signToken(otherUser.rows[0]);

  // Business days in the salon's own timezone (Asia/Kolkata default).
  // Cast to TEXT in SQL: node-postgres returns DATE as a local-midnight JS
  // Date, and toISOString() would shift IST dates back a day.
  const days = await query(
    `SELECT to_char((now() AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM-DD') AS today,
            to_char(((now() AT TIME ZONE 'Asia/Kolkata')::date + 1), 'YYYY-MM-DD') AS tomorrow`,
  );
  today = days.rows[0].today;
  tomorrow = days.rows[0].tomorrow;

  const svcA = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes)
     VALUES ($1, 'Close Cut', 500, 30) RETURNING id`,
    [salonId],
  );
  service500 = svcA.rows[0].id;
  const svcB = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes)
     VALUES ($1, 'Close Colour', 200, 30) RETURNING id`,
    [salonId],
  );
  service200 = svcB.rows[0].id;

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

/** Build the full E03 fixture on a fresh bill and return its id. */
async function buildE03Day() {
  const bill = await request('POST', '/api/v1/bills', billBody(), token);
  assert.equal(bill.status, 201);
  assert.equal(Number(bill.body.bill.total), 650, '₹700 − ₹50 = ₹650 billed, tax disabled');
  const billId = bill.body.bill.id;

  const cash = await request('POST', `/api/v1/bills/${billId}/payments`, {
    method: 'cash', amount: 200,
  }, token);
  assert.equal(cash.status, 201);

  const upi = await request('POST', `/api/v1/bills/${billId}/payments`, {
    method: 'upi', amount: 450,
  }, token);
  const confirmed = await request(
    'POST', `/api/v1/bills/${billId}/payments/${upi.body.payment.id}/confirm`,
    undefined, token,
  );
  assert.equal(confirmed.body.bill.paymentStatus, 'confirmed');

  const expense = await request('POST', '/api/v1/expenses', {
    expenseNumber: `EXP-E03-${stamp}`,
    title: 'E03 cash expense',
    category: 'Salon Supplies',
    amount: 50,
    expenseDate: today,
    paymentMethod: 'Cash',
    status: 'paid',
  }, token);
  assert.equal(expense.status, 201);

  const refund = await request('POST', `/api/v1/bills/${billId}/refunds`, {
    amount: 200,
    reason: 'E03 product return (service adaptation)',
    method: 'cash',
  }, token);
  const resolved = await request(
    'POST', `/api/v1/bills/${billId}/refunds/${refund.body.refund.id}/resolve`,
    { action: 'completed' }, token,
  );
  assert.equal(resolved.status, 200);

  return billId;
}

test('E03: preview computes the expected drawer before closing', async () => {
  await buildE03Day();

  const preview = await request(
    'GET', `/api/v1/day-close/preview?date=${today}&openingCash=1000`, undefined, token,
  );
  assert.equal(preview.status, 200);
  const r = preview.body.reconciliation;
  assert.equal(r.billedTotal, 650);
  assert.equal(r.cashCollections, 200);
  assert.equal(r.upiCollections, 450);
  assert.equal(r.cashRefunds, 200);
  assert.equal(r.cashOutflows, 50);
  // 1000 + 200 − 200 − 50 = 950
  assert.equal(r.expectedCash, 950);
  assert.equal(preview.body.closing, null, 'day not closed yet');
});

test('E03: counting ₹940 against ₹950 records a ₹10 shortage with reason', async () => {
  // A non-zero difference without a reason is rejected.
  const noReason = await request('POST', '/api/v1/day-close/close', {
    closingDate: today, openingCash: 1000, countedCash: 940,
  }, token);
  assert.equal(noReason.status, 400);
  assert.equal(noReason.body.code, 'VALIDATION_ERROR');
  assert.ok(noReason.body.error?.fieldErrors?.discrepancyReason
    || noReason.body.fieldErrors?.discrepancyReason);

  const closed = await request('POST', '/api/v1/day-close/close', {
    closingDate: today, openingCash: 1000, countedCash: 940,
    discrepancyReason: 'Shortage — investigating drawer',
  }, token);
  assert.equal(closed.status, 201);
  assert.equal(closed.body.closing.expectedCash, 950);
  assert.equal(closed.body.closing.countedCash, 940);
  assert.equal(closed.body.closing.difference, -10);
  assert.equal(closed.body.closing.status, 'closed');
  // The sales-side split is frozen into the snapshot.
  assert.equal(closed.body.closing.components.billedTotal, 650);
  assert.equal(closed.body.closing.components.upiCollections, 450);
});

test('a repeated close is rejected; reopen + re-close revises with a trail', async () => {
  const again = await request('POST', '/api/v1/day-close/close', {
    closingDate: today, openingCash: 1000, countedCash: 950,
  }, token);
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'DAY_ALREADY_CLOSED');

  // Reopen requires a reason.
  const { rows } = await query(
    'SELECT id FROM day_closings WHERE salon_id = $1 AND closing_date = $2',
    [salonId, today],
  );
  const closingId = rows[0].id;

  const noReason = await request('POST', `/api/v1/day-close/${closingId}/reopen`, {}, token);
  assert.equal(noReason.status, 400);

  const reopened = await request('POST', `/api/v1/day-close/${closingId}/reopen`, {
    reason: 'Recount requested by owner',
  }, token);
  assert.equal(reopened.status, 200);
  assert.equal(reopened.body.closing.status, 'reopened');

  // Reopening a day that is already reopened is rejected.
  const twice = await request('POST', `/api/v1/day-close/${closingId}/reopen`, {
    reason: 'again',
  }, token);
  assert.equal(twice.status, 409);
  assert.equal(twice.body.code, 'DAY_NOT_CLOSED');

  const reclosed = await request('POST', '/api/v1/day-close/close', {
    closingDate: today, openingCash: 1000, countedCash: 950,
  }, token);
  assert.equal(reclosed.status, 201);
  assert.equal(reclosed.body.closing.difference, 0);
  assert.equal(reclosed.body.closing.closeCount, 2, 'revision trail visible');
  assert.equal(reclosed.body.closing.status, 'closed');

  // After re-closing, a fresh authorised reopen is legitimate again.
  const reopenAgain = await request('POST', `/api/v1/day-close/${closingId}/reopen`, {
    reason: 'Owner wants a final recount',
  }, token);
  assert.equal(reopenAgain.status, 200);
  assert.equal(reopenAgain.body.closing.status, 'reopened');

  // Leave the day closed for the history test.
  await request('POST', '/api/v1/day-close/close', {
    closingDate: today, openingCash: 1000, countedCash: 950,
  }, token);
});

test('history lists closed days with frozen snapshots and date filters', async () => {
  const history = await request('GET', '/api/v1/day-close/history', undefined, token);
  assert.equal(history.status, 200);
  const row = history.body.closings.find((c) => c.closingDate === today);
  assert.ok(row, 'closed day present');
  assert.equal(row.expectedCash, 950);
  assert.equal(row.countedCash, 950);
  assert.ok(row.closeCount >= 2, `revision trail visible (closeCount=${row.closeCount})`);

  const scoped = await request('GET', `/api/v1/day-close/history?from=${tomorrow}&to=${tomorrow}`, undefined, token);
  assert.equal(scoped.status, 200);
  assert.ok(!scoped.body.closings.some((c) => c.closingDate === today), 'filter excludes today');
});

test('change given reduces net cash collections', async () => {
  // ₹700 cash received on a ₹650 bill with ₹50 change → net ₹650 cash.
  const bill = await request('POST', '/api/v1/bills', billBody({
    billDate: tomorrow, discount: 50, changeDue: 50,
  }), token);
  assert.equal(bill.status, 201);
  await request('POST', `/api/v1/bills/${bill.body.bill.id}/payments`, {
    method: 'cash', amount: 700,
  }, token);

  const preview = await request(
    'GET', `/api/v1/day-close/preview?date=${tomorrow}&openingCash=0`, undefined, token,
  );
  assert.equal(preview.body.reconciliation.cashCollections, 650);
  assert.equal(preview.body.reconciliation.changeGiven, 50);
});

test('unpaid bills show as pending balance; dues reflect T19 credit', async () => {
  const customer = await query(
    `INSERT INTO app_users (salon_id, name, phone) VALUES ($1, 'Credit Customer', '9000000101') RETURNING id`,
    [salonId],
  );
  const bill = await request('POST', '/api/v1/bills', billBody({
    billDate: tomorrow, customerId: Number(customer.rows[0].id),
  }), token);
  assert.equal(bill.status, 201);

  const preview = await request(
    'GET', `/api/v1/day-close/preview?date=${tomorrow}&openingCash=0`, undefined, token,
  );
  const r = preview.body.reconciliation;
  // Tomorrow now has: the change-test bill (₹650 net cash, settled) +
  // this unpaid ₹650 bill.
  assert.ok(r.pendingBalance >= 650, `pending ${r.pendingBalance}`);
  assert.ok(r.duesBalance >= 650, `dues ${r.duesBalance}`);
});

test('midnight boundary: each sale lands on exactly one local day', async () => {
  const todayPreview = await request(
    'GET', `/api/v1/day-close/preview?date=${today}&openingCash=0`, undefined, token,
  );
  // Today's billed total is still the E03 bill only (650), never tomorrow's.
  assert.equal(todayPreview.body.reconciliation.billedTotal, 650);

  const tomorrowPreview = await request(
    'GET', `/api/v1/day-close/preview?date=${tomorrow}&openingCash=0`, undefined, token,
  );
  // Tomorrow: change-test bill (650) + unpaid bill (650) = 1300.
  assert.equal(tomorrowPreview.body.reconciliation.billedTotal, 1300);
});

test('day close is owner-level: receptionists get 403', async () => {
  const preview = await request('GET', `/api/v1/day-close/preview?date=${today}`, undefined, receptionToken);
  assert.equal(preview.status, 403);

  const close = await request('POST', '/api/v1/day-close/close', {
    closingDate: tomorrow, openingCash: 0, countedCash: 0,
  }, receptionToken);
  assert.equal(close.status, 403);
});

test('salon isolation: another salon sees only its own figures', async () => {
  const preview = await request(
    'GET', `/api/v1/day-close/preview?date=${today}&openingCash=0`, undefined, otherToken,
  );
  assert.equal(preview.status, 200);
  assert.equal(preview.body.reconciliation.billedTotal, 0);
  assert.equal(preview.body.closing, null);

  const history = await request('GET', '/api/v1/day-close/history', undefined, otherToken);
  assert.equal(history.body.closings.length, 0);

  // Reopening the fixture salon's closing with the other salon's token → 404.
  const { rows } = await query(
    'SELECT id FROM day_closings WHERE salon_id = $1 LIMIT 1',
    [salonId],
  );
  const reopen = await request('POST', `/api/v1/day-close/${rows[0].id}/reopen`, {
    reason: 'hostile',
  }, otherToken);
  assert.equal(reopen.status, 404);
});

test('close input is validated', async () => {
  for (const bad of [
    { openingCash: -1, countedCash: 0 },
    { openingCash: 'abc', countedCash: 0 },
    { openingCash: 10.999, countedCash: 0 },
    { openingCash: 0 },                        // missing countedCash
    { countedCash: 0 },                        // missing openingCash
    { closingDate: 'not-a-date', openingCash: 0, countedCash: 0 },
  ]) {
    const res = await request('POST', '/api/v1/day-close/close', bad, token);
    assert.equal(res.status, 400, `${JSON.stringify(bad)} must be rejected`);
    assert.equal(res.body.code, 'VALIDATION_ERROR');
  }
});