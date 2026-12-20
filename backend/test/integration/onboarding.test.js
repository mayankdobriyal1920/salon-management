// DB-backed tests. Run only against a disposable, migrated database:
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
const EMAIL = `it-owner-${stamp}@example.invalid`;
const OTHER_EMAIL = `it-other-${stamp}@example.invalid`;

const salonBody = {
  salonName: 'Integration Salon',
  salonType: 'Unisex Salon',
  category: 'Hair, Beauty & Grooming',
  gstType: 'Unregistered',
  country: 'India',
  state: 'Maharashtra',
  city: 'Pune',
  address: 'Test Address 12',
  pincode: '411038',
  phone: '+91 98765 43210',
  email: 'owner@example.invalid',
  staff: '5 – 10',
  chairs: '4',
  workingDays: 'Mon – Sun',
  opening: '10:00 AM',
  closing: '09:00 PM',
  timezone: 'Asia/Kolkata',
};

const businessBody = {
  workingDays: ['Mon', 'Tue', 'Wed'],
  opening: '10:00',
  closing: '21:00',
  totalStaff: 8,
  serviceChairs: 4,
  washStations: 2,
  serviceRooms: 1,
  services: ['Haircut', 'Beard Trim'],
  currency: 'INR (₹)',
  invoicePrefix: 'sd',
  gstBilling: true,
  inventoryTracking: false,
};

let server;
let base;
let token;
let otherToken;
let salonId;
let otherSalonId;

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

before(async () => {
  const hash = await bcrypt.hash('password123', 4);

  const salon = await query(
    'INSERT INTO salons (name) VALUES ($1) RETURNING id',
    ['Integration Salon'],
  );
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, 'owner') RETURNING id`,
    [salonId, 'Integration Owner', EMAIL, hash],
  );
  token = signToken({ id: user.rows[0].id, salon_id: salonId, role: 'owner' });

  const other = await query(
    'INSERT INTO salons (name) VALUES ($1) RETURNING id',
    ['Other Salon'],
  );
  otherSalonId = other.rows[0].id;
  const otherUser = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, 'owner') RETURNING id`,
    [otherSalonId, 'Other Owner', OTHER_EMAIL, hash],
  );
  otherToken = signToken({
    id: otherUser.rows[0].id,
    salon_id: otherSalonId,
    role: 'owner',
  });

  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (salonId && otherSalonId) {
    // Cascades remove users, settings and services.
    await query('DELETE FROM salons WHERE id IN ($1, $2)', [
      salonId,
      otherSalonId,
    ]);
  }
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('POST /onboarding/salon saves the profile of the authenticated tenant', async () => {
  const res = await request(
    'POST',
    '/api/v1/onboarding/salon',
    salonBody,
    token,
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.salon.name, 'Integration Salon');
  assert.equal(res.body.salon.email, 'owner@example.invalid');
  assert.equal(res.body.salon.setupComplete, true);

  const db = await query('SELECT salon_type, opening_time FROM salons WHERE id = $1', [
    salonId,
  ]);
  assert.equal(db.rows[0].salon_type, 'Unisex Salon');
  assert.equal(db.rows[0].opening_time, '10:00:00');
});

test('POST /onboarding/business-setup persists settings and services', async () => {
  const res = await request(
    'POST',
    '/api/v1/onboarding/business-setup',
    businessBody,
    token,
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.settings.currency, 'INR');
  assert.equal(res.body.settings.invoicePrefix, 'SD');
  assert.equal(res.body.services.length, 2);

  const settings = await query(
    'SELECT * FROM salon_settings WHERE salon_id = $1',
    [salonId],
  );
  assert.deepEqual(settings.rows[0].working_days, ['Mon', 'Tue', 'Wed']);
  assert.equal(settings.rows[0].total_staff, 8);
});

test('GET /onboarding/status reports real progress and salon name', async () => {
  const res = await request('GET', '/api/v1/onboarding/status', undefined, token);
  assert.equal(res.status, 200);
  assert.equal(res.body.salonName, 'Integration Salon');
  assert.equal(res.body.salon.setupComplete, true);
  assert.equal(res.body.salon.onboardingComplete, true);
  assert.equal(res.body.services.length, 2);
});

test('onboarding routes require a bearer token', async () => {
  const res = await request('POST', '/api/v1/onboarding/salon', salonBody);
  assert.equal(res.status, 401);
  assert.equal(res.body.code, 'INVALID_TOKEN');
});

test('a different tenant cannot modify another salon', async () => {
  const res = await request(
    'POST',
    '/api/v1/onboarding/salon',
    { ...salonBody, salonName: 'Hacked Salon', salonId },
    otherToken,
  );
  assert.equal(res.status, 200);

  const first = await query('SELECT name FROM salons WHERE id = $1', [salonId]);
  assert.equal(first.rows[0].name, 'Integration Salon');
  const second = await query('SELECT name FROM salons WHERE id = $1', [
    otherSalonId,
  ]);
  assert.equal(second.rows[0].name, 'Hacked Salon');
});

test('repeat business setup replaces the starter services idempotently', async () => {
  const res = await request(
    'POST',
    '/api/v1/onboarding/business-setup',
    { ...businessBody, services: ['Only One'] },
    token,
  );
  assert.equal(res.status, 200);
  const rows = await query('SELECT name FROM services WHERE salon_id = $1', [
    salonId,
  ]);
  assert.deepEqual(
    rows.rows.map((row) => row.name),
    ['Only One'],
  );
});

test('invalid payloads return structured field errors', async () => {
  const res = await request(
    'POST',
    '/api/v1/onboarding/business-setup',
    { ...businessBody, workingDays: ['Funday'] },
    token,
  );
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'VALIDATION_ERROR');
  assert.ok(res.body.fieldErrors.workingDays);
});
