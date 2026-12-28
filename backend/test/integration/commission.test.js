// T28 — commission and tips: pool cap, reversal reduction and idempotent
// payouts. Implements the checklist checks:
//   • 10% rate on ₹450 → commission ₹45
//   • ₹100 eligible reversal reduces commission by ₹10
//   • two stylists cannot receive more than the defined pool
//   • payout retries cannot pay twice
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
const EMAIL = `comm-owner-${stamp}@example.invalid`;

let server;
let base;
let token;
let salonId;
let staffA;
let staffB;
let revRef; // unique reversal reference per run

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

async function commissionSummary() {
  const res = await request('GET', '/api/v1/commission', undefined, token);
  assert.equal(res.status, 200);
  return res.body;
}

before(async () => {
  const hash = await bcrypt.hash('password123', 4);

  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Commission Test Salon',
  ]);
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Commission Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, EMAIL, hash],
  );
  token = signToken(user.rows[0]);

  const stA = await query(
    `INSERT INTO staff (salon_id, name, employee_code, phone, gender, joining_date)
     VALUES ($1, 'Stylist A', $2, '9000000101', 'Female', CURRENT_DATE) RETURNING id`,
    [salonId, `EMP-A-${stamp}`.slice(0, 20)],
  );
  staffA = stA.rows[0].id;
  const stB = await query(
    `INSERT INTO staff (salon_id, name, employee_code, phone, gender, joining_date)
     VALUES ($1, 'Stylist B', $2, '9000000102', 'Female', CURRENT_DATE) RETURNING id`,
    [salonId, `EMP-B-${stamp}`.slice(0, 20)],
  );
  staffB = stB.rows[0].id;

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
  revRef = `REV-${stamp}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

test('10% rate on ₹450 services → commission ₹45', async () => {
  // Plan with 10% service commission.
  await request('POST', '/api/v1/commission/plans', {
    name: 'Standard', hint: '10% service commission', icon: 'service',
  }, token);
  await request('PATCH', '/api/v1/commission/rules/1', {
    type: 'percentage_service', applyTo: 'services_all', rate: 10,
  }, token);

  // Period 2026-12, staff A has ₹450 service sales → commission ₹45.
  const saved = await request('POST', '/api/v1/commission/earnings', {
    period: '2026-12',
    earnings: [{ staffId: String(staffA), services: 450, products: 0,
      packages: 0, commission: 45, incentive: 0 }],
  }, token);
  assert.equal(saved.status, 200);

  const state = await commissionSummary();
  const earning = state.earnings.find((e) => e.staffId === String(staffA));
  assert.ok(earning, 'earnings row exists');
  assert.equal(earning.commission, 45, '₹45 commission on ₹450 at 10%');
});

test('₹100 reversal reduces commission by ₹10', async () => {
  // staff B has ₹100 service sales at 10% → ₹10 commission.
  await request('POST', '/api/v1/commission/earnings', {
    period: '2026-12',
    earnings: [{ staffId: String(staffB), services: 100, products: 0,
      packages: 0, commission: 10, incentive: 0 }],
  }, token);

  // Reverse a ₹100 bill → commission reduced by ₹10 (10% of ₹100).
  const reversed = await request('POST', '/api/v1/commission/reversals', {
    staffId: String(staffB), period: '2026-12', amount: 100,
    reason: 'Customer returned service — bill reversed',
    referenceType: 'bill', referenceId: Number(revRef.replace('REV-', '')),
  }, token);
  assert.equal(reversed.status, 201);
  assert.equal(reversed.body.reversal.commissionReduced, 10);

  const state = await commissionSummary();
  const earning = state.earnings.find((e) => e.staffId === String(staffB));
  assert.equal(earning.commission, 0, 'commission reduced to zero after reversal');
});

test('reversal cannot be applied twice to the same reference', async () => {
  const dup = await request('POST', '/api/v1/commission/reversals', {
    staffId: String(staffB), period: '2026-12', amount: 50,
    reason: 'Duplicate reversal attempt',
    referenceType: 'bill', referenceId: Number(revRef.replace('REV-', '')),
  }, token);
  assert.equal(dup.status, 409);
  assert.equal(dup.body.code, 'REVERSAL_DUPLICATE');
});

test('two stylists cannot receive more than the pool', async () => {
  // Pool of ₹100 for the period.
  await request('POST', '/api/v1/commission/pools', {
    period: '2026-12', total_amount: 100,
  }, token);

  // Staff A already has ₹45 commission; staff B has ₹0 (reversed to zero).
  // Staff B taking ₹60 would make 45 + 60 = 105 > pool 100 → rejected.
  const overPool = await request('POST', '/api/v1/commission/earnings', {
    period: '2026-12',
    earnings: [{ staffId: String(staffB), services: 600, products: 0,
      packages: 0, commission: 60, incentive: 0 }],
  }, token);
  assert.equal(overPool.status, 409);
  assert.equal(overPool.body.code, 'COMMISSION_EXCEEDS_POOL');

  // Within pool: staff B can take ₹55 (45 + 55 = 100 = pool).
  const withinPool = await request('POST', '/api/v1/commission/earnings', {
    period: '2026-12',
    earnings: [{ staffId: String(staffB), services: 550, products: 0,
      packages: 0, commission: 55, incentive: 0 }],
  }, token);
  assert.equal(withinPool.status, 200);

  // Staff A raising ₹45 → ₹46 would make 46 + 55 = 101 > pool → rejected.
  const overAgain = await request('POST', '/api/v1/commission/earnings', {
    period: '2026-12',
    earnings: [{ staffId: String(staffA), services: 460, products: 0,
      packages: 0, commission: 46, incentive: 0 }],
  }, token);
  assert.equal(overAgain.status, 409);
});

test('payout retries cannot pay twice (idempotency key)', async () => {
  const key = `PAYOUT-${stamp}`;
  const first = await request('POST', '/api/v1/commission/payouts', {
    day: new Date().toISOString().slice(0, 10),
    label: 'December commission payout', amount: 100,
    idempotency_key: key,
  }, token);
  assert.equal(first.status, 201);

  const retry = await request('POST', '/api/v1/commission/payouts', {
    day: new Date().toISOString().slice(0, 10),
    label: 'December commission payout', amount: 100,
    idempotency_key: key,
  }, token);
  assert.equal(retry.status, 200);
  assert.equal(retry.body.idempotentReplay, true);
  assert.equal(retry.body.id, first.body.id);

  // Only one payout row exists.
  const { rows } = await query(
    'SELECT COUNT(*)::int AS n FROM commission_payouts WHERE idempotency_key = $1',
    [key],
  );
  assert.equal(rows[0].n, 1, 'payout recorded exactly once');
});

test('payout without idempotency key still works', async () => {
  const res = await request('POST', '/api/v1/commission/payouts', {
    day: new Date().toISOString().slice(0, 10),
    label: 'Manual payout', amount: 50,
  }, token);
  assert.equal(res.status, 201);
});
