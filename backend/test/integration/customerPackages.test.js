// T29 — customer package purchases, redemptions and reversals (prepaid visit
// balances). Implements the checklist checks:
//   • A five-visit pack leaves four after one visit.
//   • Retrying leaves four (idempotent redemption — same reference does not
//     deduct twice).
//   • An authorised reversal restores five.
//   • An expired pack is explained (409 on redemption).
//   • No double revenue: two devices attempting the final visit — exactly one
//     succeeds.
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
const EMAIL = `pack-owner-${stamp}@example.invalid`;

let server;
let base;
let token;
let salonId;
let customerId;
let packageId;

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

async function cpRow(customerPackageId) {
  const { rows } = await query(
    'SELECT sessions_remaining, status FROM customer_packages WHERE id = $1',
    [customerPackageId],
  );
  return rows[0];
}

before(async () => {
  const hash = await bcrypt.hash('password123', 4);

  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Package Test Salon',
  ]);
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Pack Owner', $2, $3, 'receptionist') RETURNING id, salon_id, role`,
    [salonId, EMAIL, hash],
  );
  token = signToken(user.rows[0]);

  const cust = await query(
    `INSERT INTO app_users (salon_id, name, phone)
     VALUES ($1, 'Pack Customer', '9000000201') RETURNING id`,
    [salonId],
  );
  customerId = cust.rows[0].id;

  // A 5-visit haircut pack: 5 sessions × Hair Cut service.
  const svc = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes)
     VALUES ($1, 'Hair Cut', 300, 30) RETURNING id`,
    [salonId],
  );
  const serviceId = svc.rows[0].id;
  const pkg = await query(
    `INSERT INTO packages (salon_id, name, package_code, category, price,
                          validity_months, status)
     VALUES ($1, '5-Visit Haircut Pack', 'PACK-5', 'Hair', 1200, 12, 'active')
     RETURNING id`,
    [salonId],
  );
  packageId = pkg.rows[0].id;
  await query(
    `INSERT INTO package_items (package_id, service_id, sessions)
     VALUES ($1, $2, 5)`,
    [packageId, serviceId],
  );

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

test('purchase a 5-visit pack → sessions_remaining = 5', async () => {
  const expiry = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const created = await request('POST', '/api/v1/packages/purchase', {
    customer_id: Number(customerId),
    package_id: Number(packageId),
    expiry_date: expiry,
  }, token);
  assert.equal(created.status, 201);
  assert.equal(created.body.customerPackage.sessionsPurchased, 5);
  assert.equal(created.body.customerPackage.sessionsRemaining, 5);
  assert.equal(created.body.customerPackage.status, 'active');
});

test('redeem 1 session → sessions_remaining = 4', async () => {
  // Purchase first.
  const expiry = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const created = await request('POST', '/api/v1/packages/purchase', {
    customer_id: Number(customerId),
    package_id: Number(packageId),
    expiry_date: expiry,
  }, token);
  assert.equal(created.status, 201);
  const cpId = created.body.customerPackage.id;

  const redeemed = await request('POST', '/api/v1/packages/customer-packages/redeem', {
    customer_package_id: Number(cpId),
    sessions_used: 1,
    reference_type: 'appointment',
    reference_id: 1001,
  }, token);
  assert.equal(redeemed.status, 200);
  assert.equal(redeemed.body.customerPackage.sessionsRemaining, 4);
  assert.equal(redeemed.body.sessionsUsed, 1);
});

test('retrying the same redemption leaves 4 (idempotent)', async () => {
  const expiry = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const created = await request('POST', '/api/v1/packages/purchase', {
    customer_id: Number(customerId),
    package_id: Number(packageId),
    expiry_date: expiry,
  }, token);
  assert.equal(created.status, 201);
  const cpId = created.body.customerPackage.id;

  await request('POST', '/api/v1/packages/customer-packages/redeem', {
    customer_package_id: Number(cpId),
    sessions_used: 1,
    reference_type: 'appointment',
    reference_id: 1002,
  }, token);

  // Retry with the same reference → no further deduction.
  const retried = await request('POST', '/api/v1/packages/customer-packages/redeem', {
    customer_package_id: Number(cpId),
    sessions_used: 1,
    reference_type: 'appointment',
    reference_id: 1002,
  }, token);
  assert.equal(retried.status, 200);
  assert.equal(retried.body.idempotentReplay, true);
  assert.equal(retried.body.customerPackage.sessionsRemaining, 4);
});

test('authorised reversal restores sessions', async () => {
  const expiry = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const created = await request('POST', '/api/v1/packages/purchase', {
    customer_id: Number(customerId),
    package_id: Number(packageId),
    expiry_date: expiry,
  }, token);
  assert.equal(created.status, 201);
  const cpId = created.body.customerPackage.id;

  // Redeem 2 sessions → 3 left.
  await request('POST', '/api/v1/packages/customer-packages/redeem', {
    customer_package_id: Number(cpId),
    sessions_used: 2,
    reference_type: 'appointment',
    reference_id: 1003,
  }, token);
  let cp = await cpRow(cpId);
  assert.equal(cp.sessions_remaining, 3);

  // Reverse the redemption → restores 2 → 5.
  const reversed = await request('POST', `/api/v1/packages/customer-packages/${cpId}/reverse`, {
    sessions_used: 2,
    reason: 'Customer cancelled the appointment',
  }, token);
  assert.equal(reversed.status, 200);
  assert.equal(reversed.body.sessionsRestored, 2);

  cp = await cpRow(cpId);
  assert.equal(cp.sessions_remaining, 5);
  assert.equal(cp.status, 'active');
});

test('an expired pack cannot be redeemed', async () => {
  const expiry = new Date(Date.now() - 86400000).toISOString().slice(0, 10); // yesterday
  const created = await request('POST', '/api/v1/packages/purchase', {
    customer_id: Number(customerId),
    package_id: Number(packageId),
    expiry_date: expiry,
  }, token);
  assert.equal(created.status, 201);
  const cpId = created.body.customerPackage.id;

  const redeemed = await request('POST', '/api/v1/packages/customer-packages/redeem', {
    customer_package_id: Number(cpId),
    sessions_used: 1,
    reference_type: 'appointment',
    reference_id: 1004,
  }, token);
  assert.equal(redeemed.status, 409);
  assert.equal(redeemed.body.code, 'PACKAGE_EXPIRED');
});

test('two concurrent redemptions for the final visit — exactly one succeeds', async () => {
  const expiry = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const created = await request('POST', '/api/v1/packages/purchase', {
    customer_id: Number(customerId),
    package_id: Number(packageId),
    expiry_date: expiry,
  }, token);
  assert.equal(created.status, 201);
  const cpId = created.body.customerPackage.id;

  // Redeem 4 sessions → 1 left.
  await request('POST', '/api/v1/packages/customer-packages/redeem', {
    customer_package_id: Number(cpId),
    sessions_used: 4,
    reference_type: 'appointment',
    reference_id: 1005,
  }, token);

  // Two devices attempt to redeem the final 1 session concurrently.
  const results = await Promise.all([
    request('POST', '/api/v1/packages/customer-packages/redeem', {
      customer_package_id: Number(cpId),
      sessions_used: 1,
      reference_type: 'appointment',
      reference_id: 1006,
    }, token),
    request('POST', '/api/v1/packages/customer-packages/redeem', {
      customer_package_id: Number(cpId),
      sessions_used: 1,
      reference_type: 'appointment',
      reference_id: 1007,
    }, token),
  ]);

  const successes = results.filter((r) => r.status === 200);
  const failures = results.filter((r) => r.status === 409);
  assert.equal(successes.length, 1, 'exactly one concurrent redemption wins');
  assert.equal(failures.length, 1, 'the other is rejected');

  cp = await cpRow(cpId);
  assert.equal(cp.sessions_remaining, 0, 'sessions_remaining reaches 0');
  assert.equal(cp.status, 'completed', 'pack marked completed');
});

test('listing customer packages shows remaining balance', async () => {
  const expiry = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const created = await request('POST', '/api/v1/packages/purchase', {
    customer_id: Number(customerId),
    package_id: Number(packageId),
    expiry_date: expiry,
  }, token);
  assert.equal(created.status, 201);

  const listed = await request('GET', `/api/v1/packages/customers/${customerId}/packages`, undefined, token);
  assert.equal(listed.status, 200);
  assert.ok(listed.body.customerPackages.some(
    (p) => p.id === created.body.customerPackage.id && p.sessionsRemaining === 5,
  ));
});

test('redemption history is recorded', async () => {
  const expiry = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const created = await request('POST', '/api/v1/packages/purchase', {
    customer_id: Number(customerId),
    package_id: Number(packageId),
    expiry_date: expiry,
  }, token);
  const cpId = created.body.customerPackage.id;

  await request('POST', '/api/v1/packages/customer-packages/redeem', {
    customer_package_id: Number(cpId),
    sessions_used: 1,
    reference_type: 'bill',
    reference_id: 9001,
  }, token);

  const hist = await request('GET', `/api/v1/packages/customer-packages/${cpId}/redemptions`, undefined, token);
  assert.equal(hist.status, 200);
  assert.equal(hist.body.redemptions.length, 1);
  assert.equal(hist.body.redemptions[0].sessionsUsed, 1);
  assert.equal(hist.body.redemptions[0].referenceType, 'bill');
  assert.equal(hist.body.redemptions[0].referenceId, 9001);
});
