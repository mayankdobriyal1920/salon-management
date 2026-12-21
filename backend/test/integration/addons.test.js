// DB-backed add-on API tests. Run only against a disposable, migrated database:
//   TEST_DATABASE_URL=postgresql://... npm run test:db
//
// The happy-path test submits five add-ons through the same multipart form
// payload the "Add Add-on" modal builds (name, price, durationMinutes,
// description, active — no photo), then verifies each creation and the list.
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
const EMAIL = `it-addons-${stamp}@example.invalid`;

/** The five add-ons submitted through the form below. */
const FORM_ADDONS = [
  { name: 'Hair Serum', price: '299', durationMinutes: '10', description: 'Nourishing hair serum for shine and frizz control.', active: 'true' },
  { name: 'Scalp Massage', price: '399', durationMinutes: '15', description: 'Relaxing massage for the scalp.', active: 'true' },
  { name: 'Face Clean-up', price: '699', durationMinutes: '20', description: 'Gentle cleansing and exfoliation.', active: 'true' },
  { name: 'Nail Art', price: '199', durationMinutes: '10', description: 'Creative nail art designs.', active: 'false' },
  { name: 'Hot Towel', price: '199', durationMinutes: '5', description: '', active: 'true' },
];

let server;
let base;
let token;
let salonId;

/** Submit one add-on exactly like the modal does: multipart form data. */
async function submitAddonForm(fields) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const response = await fetch(`${base}/api/v1/addons`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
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
    ['Addons Test Salon'],
  );
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, 'owner') RETURNING id`,
    [salonId, 'Addons Owner', EMAIL, hash],
  );
  token = signToken({ id: user.rows[0].id, salon_id: salonId, role: 'owner' });

  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (salonId) {
    // Cascades remove users and add-ons.
    await query('DELETE FROM salons WHERE id = $1', [salonId]);
  }
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('POST /api/v1/addons creates the five add-ons submitted through the form', async () => {
  const created = [];
  for (const fields of FORM_ADDONS) {
    const res = await submitAddonForm(fields);
    assert.equal(
      res.status,
      201,
      `expected 201 for "${fields.name}", got ${res.status}: ${JSON.stringify(res.body)}`,
    );
    assert.equal(res.body.addon.name, fields.name);
    assert.equal(res.body.addon.price, Number(fields.price));
    assert.equal(res.body.addon.durationMinutes, Number(fields.durationMinutes));
    assert.equal(res.body.addon.isActive, fields.active === 'true');
    // Empty descriptions come back as null (same as the modal's trim).
    assert.equal(res.body.addon.description, fields.description || null);
    assert.equal(typeof res.body.addon.id, 'string');
    assert.ok(res.body.addon.id.length > 0);
    created.push(res.body.addon);
  }
  assert.equal(created.length, 5);
  // Ids are unique across the batch.
  assert.equal(new Set(created.map((addon) => addon.id)).size, 5);
});

test('GET /api/v1/addons lists all five submitted add-ons', async () => {
  const response = await fetch(`${base}/api/v1/addons`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.addons.length, 5);
  const names = body.addons.map((addon) => addon.name);
  for (const fields of FORM_ADDONS) {
    assert.ok(names.includes(fields.name), `missing "${fields.name}" in list`);
  }
});

test('the form contract rejects invalid and duplicate submissions', async () => {
  // Missing name → 400 VALIDATION_ERROR with a name field error.
  const missing = await submitAddonForm({
    price: '100',
    durationMinutes: '10',
    active: 'true',
  });
  assert.equal(missing.status, 400);
  assert.equal(missing.body.code, 'VALIDATION_ERROR');
  assert.ok(missing.body.fieldErrors?.name);

  // Duplicate name → 409 ADDON_NAME_IN_USE (case-insensitive per salon).
  const dupe = await submitAddonForm({
    name: 'hair serum',
    price: '1',
    durationMinutes: '5',
    active: 'true',
  });
  assert.equal(dupe.status, 409);
  assert.equal(dupe.body.code, 'ADDON_NAME_IN_USE');
});