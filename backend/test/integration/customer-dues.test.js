// T19 — advances and customer dues: the acceptance scenario (₹100 advance +
// ₹300 payment on a ₹650 bill leaves ₹250, later payment settles to zero
// without counting a second sale), salon isolation, validation and the
// owner-facing dues list. Run against a disposable migrated database:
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
const EMAIL = `dues-owner-${stamp}@example.invalid`;
const OTHER_EMAIL = `dues-other-${stamp}@example.invalid`;

let server;
let base;
let token;
let otherToken;
let salonId;
let otherSalonId;
let service500;
let service150;
let customerA; // main-salon customer used by most tests
let customerOther; // other-salon customer (isolation fixture)
let otherBillId; // other-salon bill (cross-salon reference fixture)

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
  customerName: 'Dues Test Customer',
  services: [{ id: service500, quantity: 1 }, { id: service150, quantity: 1 }],
  addons: [],
  discount: 0,
  notes: null,
  ...overrides,
});

before(async () => {
  const hash = await bcrypt.hash('password123', 4);

  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Dues Test Salon',
  ]);
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Dues Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, EMAIL, hash],
  );
  token = signToken(user.rows[0]);

  const otherSalon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Dues Other Salon',
  ]);
  otherSalonId = otherSalon.rows[0].id;
  const otherUser = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Other Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [otherSalonId, OTHER_EMAIL, hash],
  );
  otherToken = signToken(otherUser.rows[0]);

  const svc500 = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes)
     VALUES ($1, 'Dues Hair Cut', 500, 30) RETURNING id`,
    [salonId],
  );
  service500 = svc500.rows[0].id;
  const svc150 = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes)
     VALUES ($1, 'Dues Beard Trim', 150, 20) RETURNING id`,
    [salonId],
  );
  service150 = svc150.rows[0].id;

  const custA = await query(
    `INSERT INTO app_users (salon_id, name, phone) VALUES ($1, 'Dues Regular', '9000000001') RETURNING id`,
    [salonId],
  );
  customerA = custA.rows[0].id;
  const custOther = await query(
    `INSERT INTO app_users (salon_id, name, phone) VALUES ($1, 'Other Person', '9000000002') RETURNING id`,
    [otherSalonId],
  );
  customerOther = custOther.rows[0].id;

  // A bill in the OTHER salon for cross-salon reference tests.
  const otherSvc = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes)
     VALUES ($1, 'Other Service', 100, 30) RETURNING id`,
    [otherSalonId],
  );
  const otherBill = await query(
    `INSERT INTO bills (salon_id, customer_name, bill_date, total)
     VALUES ($1, 'Other Customer', CURRENT_DATE, 100) RETURNING id`,
    [otherSalonId],
  );
  otherBillId = otherBill.rows[0].id;
  void otherSvc;

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

test('advance + partial payment leaves the exact remaining due', async () => {
  // ₹100 advance before any bill.
  const adv = await request('POST', `/api/v1/customers/${customerA}/advance`, {
    amount: 100,
    description: 'advance for next visit',
  }, token);
  assert.equal(adv.status, 201);
  assert.equal(adv.body.dues.advanceBalance, 100);
  assert.equal(adv.body.dues.amountDue, 0);

  // ₹650 bill linked to the customer.
  const bill = await request('POST', '/api/v1/bills', billBody({ customerId: Number(customerA) }), token);
  assert.equal(bill.status, 201);
  assert.equal(Number(bill.body.bill.total), 650);
  assert.equal(bill.body.bill.customerId, String(customerA));

  // ₹300 collected → ₹250 due.
  const pay = await request('POST', `/api/v1/customers/${customerA}/payments`, {
    amount: 300,
    billId: Number(bill.body.bill.id),
    method: 'upi',
  }, token);
  assert.equal(pay.status, 201);
  assert.equal(pay.body.dues.amountDue, 250);
  assert.equal(pay.body.dues.advanceBalance, 0);
  assert.equal(pay.body.dues.history.length, 2);

  // The sale is counted exactly once: one bill, total still 650.
  const bills = await request('GET', '/api/v1/bills', undefined, token);
  const mine = bills.body.bills.filter((b) => b.customerId === String(customerA));
  assert.equal(mine.length, 1);
  assert.equal(Number(mine[0].total), 650);

  // Later ₹250 payment settles the balance to zero.
  const settle = await request('POST', `/api/v1/customers/${customerA}/payments`, {
    amount: 250,
    method: 'cash',
  }, token);
  assert.equal(settle.status, 201);
  assert.equal(settle.body.dues.amountDue, 0);
  assert.equal(settle.body.dues.advanceBalance, 0);
});

test('over-collection becomes prepaid credit, not extra revenue', async () => {
  // ₹500 advance, ₹150 bill → ₹350 credit remains.
  const adv = await request('POST', `/api/v1/customers/${customerA}/advance`, {
    amount: 500,
  }, token);
  assert.equal(adv.status, 201);

  const bill = await request('POST', '/api/v1/bills', billBody({
    customerId: Number(customerA),
    services: [{ id: service150, quantity: 1 }],
  }), token);
  assert.equal(bill.status, 201);

  const dues = await request('GET', `/api/v1/customers/${customerA}/dues`, undefined, token);
  assert.equal(dues.status, 200);
  assert.equal(dues.body.dues.advanceBalance, 350);
  assert.equal(dues.body.dues.amountDue, 0);
  assert.equal(dues.body.dues.totalBilled, 800); // 650 + 150, counted once each
});

test('held (draft) bills are not billed until finalized', async () => {
  const cust = await query(
    `INSERT INTO app_users (salon_id, name, phone) VALUES ($1, 'Draft Person', '9000000003') RETURNING id`,
    [salonId],
  );
  const customerId = cust.rows[0].id;

  const held = await request('POST', '/api/v1/bills/holds', billBody({ customerId: Number(customerId) }), token);
  assert.equal(held.status, 201);

  const dues = await request('GET', `/api/v1/customers/${customerId}/dues`, undefined, token);
  assert.equal(dues.body.dues.amountDue, 0, 'draft bills must not create dues');

  const finalized = await request('POST', `/api/v1/bills/${held.body.bill.id}/finalize`, undefined, token);
  assert.equal(finalized.status, 200);

  const afterFinalize = await request('GET', `/api/v1/customers/${customerId}/dues`, undefined, token);
  assert.equal(afterFinalize.body.dues.amountDue, 650);
});

test('dues list shows only customers with non-zero balances', async () => {
  const list = await request('GET', '/api/v1/customers/dues', undefined, token);
  assert.equal(list.status, 200);
  // customerA settled to zero after the first test? No — second test left 350 credit.
  const ids = list.body.customers.map((c) => c.id);
  assert.ok(ids.includes(String(customerA)), 'customer with credit must be listed');
  const settled = list.body.customers.find((c) => c.amountDue === 0 && c.advanceBalance === 0);
  assert.equal(settled, undefined, 'settled customers must not be listed');
  // The other salon's data never appears.
  assert.ok(!ids.includes(String(customerOther)));
});

test('amounts are validated strictly (paise precision, positive only)', async () => {
  for (const bad of [0, -50, 'abc', null, undefined, 10.999]) {
    const res = await request('POST', `/api/v1/customers/${customerA}/advance`, {
      amount: bad,
    }, token);
    assert.equal(res.status, 400, `amount ${JSON.stringify(bad)} must be rejected`);
    assert.equal(res.body.code, 'VALIDATION_ERROR');
  }
  // Paise-precise amounts are accepted.
  const ok = await request('POST', `/api/v1/customers/${customerA}/advance`, {
    amount: 0.01,
  }, token);
  assert.equal(ok.status, 201);
});

test('invalid payment method and note length are rejected', async () => {
  const badMethod = await request('POST', `/api/v1/customers/${customerA}/payments`, {
    amount: 10,
    method: 'bitcoin',
  }, token);
  assert.equal(badMethod.status, 400);

  const longNote = await request('POST', `/api/v1/customers/${customerA}/advance`, {
    amount: 10,
    description: 'x'.repeat(501),
  }, token);
  assert.equal(longNote.status, 400);
});

test('credit requires an identifiable customer in this salon', async () => {
  // Unknown customer.
  const missing = await request('POST', '/api/v1/customers/999999999/advance', {
    amount: 10,
  }, token);
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 'CUSTOMER_NOT_FOUND');

  // Other salon's customer.
  const cross = await request('POST', `/api/v1/customers/${customerOther}/advance`, {
    amount: 10,
  }, token);
  assert.equal(cross.status, 404);

  const crossDues = await request('GET', `/api/v1/customers/${customerOther}/dues`, undefined, token);
  assert.equal(crossDues.status, 404);
});

test('payments cannot reference a bill from another salon', async () => {
  const res = await request('POST', `/api/v1/customers/${customerA}/payments`, {
    amount: 10,
    billId: Number(otherBillId),
  }, token);
  assert.equal(res.status, 404);
  assert.equal(res.body.code, 'BILL_NOT_FOUND');
});

test('bills reject customers from another salon', async () => {
  const res = await request('POST', '/api/v1/bills', billBody({
    customerId: Number(customerOther),
  }), token);
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'VALIDATION_ERROR');
});

test('unauthenticated dues access is rejected', async () => {
  const res = await request('GET', `/api/v1/customers/${customerA}/dues`);
  assert.equal(res.status, 401);
});