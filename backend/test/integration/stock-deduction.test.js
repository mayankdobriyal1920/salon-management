// T25 — deduct stock at the right moment. Implements the checklist scenario:
//   from 1,000 ml (2 × 500 ml bottles), a service consumes 20 ml and a sale
//   sells one 500 ml bottle → 480 ml remain. Retry leaves 480. Returning the
//   unopened bottle restores 980. Cancelling an unstarted service consumes
//   zero. Plus: recipe CRUD, editable actuals, shortage policy, separate
//   wastage/damage/return types, and salon isolation.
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
const EMAIL = `stock-owner-${stamp}@example.invalid`;
const OTHER_EMAIL = `stock-other-${stamp}@example.invalid`;

let server;
let base;
let token;
let otherToken;
let salonId;
let otherSalonId;
let shampooId;   // 500 ml bottle, content-sized
let washServiceId;
let cutServiceId;
let seq = 0;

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

function productBody(overrides = {}) {
  seq += 1;
  return {
    name: `Stock Product ${seq}`,
    sku: `INV-T25-${stamp}-${seq}`,
    category: 'Hair Care',
    brand: 'FixtureBrand',
    quantity: '0',
    unit: 'Bottle',
    ...overrides,
  };
}

/** Create an appointment (with one service) directly as a fixture. */
async function makeAppointment(serviceId, status = 'confirmed') {
  const appt = await query(
    `INSERT INTO appointments (salon_id, appointment_date, start_time, duration_minutes, status, total_price)
     VALUES ($1, CURRENT_DATE, '10:00', 30, $2, 0) RETURNING id`,
    [salonId, status],
  );
  const appointmentId = appt.rows[0].id;
  await query(
    `INSERT INTO appointment_services (appointment_id, service_id, service_name, price, quantity)
     VALUES ($1, $2, 'Fixture Service', 0, 1)`,
    [appointmentId, serviceId],
  );
  return String(appointmentId);
}

async function productContentRemaining(productId) {
  const res = await request('GET', '/api/v1/inventory/products', undefined, token);
  const product = res.body.products.find((p) => p.id === String(productId));
  return product ? product.contentRemaining : undefined;
}

before(async () => {
  const hash = await bcrypt.hash('password123', 4);

  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Stock Deduction Test Salon',
  ]);
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Stock Tester', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, EMAIL, hash],
  );
  token = signToken(user.rows[0]);

  const otherSalon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Stock Other Salon',
  ]);
  otherSalonId = otherSalon.rows[0].id;
  const otherUser = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Other Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [otherSalonId, OTHER_EMAIL, hash],
  );
  otherToken = signToken(otherUser.rows[0]);

  // A 500 ml shampoo bottle — content-sized, sell + service use.
  const shampoo = await query(
    `INSERT INTO inventory_products
       (salon_id, name, sku, category, brand, quantity, unit,
        content_quantity, content_unit, usage_type, selling_price)
     VALUES ($1, 'Fixture Shampoo 500ml', $2, 'Hair Care', 'FixtureBrand',
             2, 'Bottle', 500, 'ml', 'both', 250)
     RETURNING id`,
    [salonId, `INV-T25-SHAM-${stamp}`],
  );
  shampooId = shampoo.rows[0].id;

  const wash = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes)
     VALUES ($1, 'Fixture Wash', 100, 30) RETURNING id`,
    [salonId],
  );
  washServiceId = wash.rows[0].id;
  const cut = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes)
     VALUES ($1, 'Fixture Cut', 300, 30) RETURNING id`,
    [salonId],
  );
  cutServiceId = cut.rows[0].id;

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

test('the checklist scenario: 1000 ml − 20 ml service − 1 sold bottle = 480 ml', async () => {
  // Recipe: the wash uses 20 ml of the shampoo.
  const recipe = await request('POST', '/api/v1/inventory/recipes', {
    serviceId: String(washServiceId),
    productId: String(shampooId),
    amount: 20,
  }, token);
  assert.equal(recipe.status, 201);

  // Opening: 2 bottles × 500 ml = 1,000 ml.
  assert.equal(await productContentRemaining(shampooId), 1000);

  // A service consumes 20 ml on completion.
  const apptId = await makeAppointment(washServiceId);
  const completed = await request('PATCH', `/api/v1/appointments/${apptId}/status`, {
    status: 'completed',
  }, token);
  assert.equal(completed.status, 200);
  assert.equal(await productContentRemaining(shampooId), 980);

  // A retail sale sells one 500 ml bottle when the bill is issued.
  const bill = await request('POST', '/api/v1/bills', {
    customerType: 'women',
    billDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'cash',
    services: [],
    addons: [],
    products: [{ id: Number(shampooId), quantity: 1 }],
    discount: 0,
  }, token);
  assert.equal(bill.status, 201);
  assert.equal(Number(bill.body.bill.total), 250, 'priced at catalogue selling price');
  // 1 bottle left (500 ml) minus the 20 ml used = 480 ml.
  assert.equal(await productContentRemaining(shampooId), 480);

  // Retry (re-finalize is impossible; a second finalize attempt 409s and
  // changes nothing).
  const retry = await request('POST', `/api/v1/bills/${bill.body.bill.id}/finalize`, undefined, token);
  assert.equal(retry.status, 409);
  assert.equal(await productContentRemaining(shampooId), 480, 'retry leaves 480');

  // Returning the unopened sold bottle restores it: 2 × 500 − 20 = 980.
  const returned = await request('POST', `/api/v1/inventory/products/${shampooId}/adjust`, {
    change: 1, reason: 'Customer returned unopened bottle', type: 'Return',
  }, token);
  assert.equal(returned.status, 200);
  assert.equal(returned.body.movement.type, 'Return');
  assert.equal(await productContentRemaining(shampooId), 980);
});

test('completing the same appointment twice consumes once', async () => {
  const apptId = await makeAppointment(washServiceId);
  const before = await productContentRemaining(shampooId);

  await request('PATCH', `/api/v1/appointments/${apptId}/status`, { status: 'completed' }, token);
  const afterFirst = await productContentRemaining(shampooId);
  assert.equal(before - afterFirst, 20, 'first completion consumes 20 ml');

  await request('PATCH', `/api/v1/appointments/${apptId}/status`, { status: 'completed' }, token);
  const afterSecond = await productContentRemaining(shampooId);
  assert.equal(afterFirst, afterSecond, 'retry consumes nothing more');
});

test('cancelling an unstarted service consumes zero', async () => {
  const before = await productContentRemaining(shampooId);
  const apptId = await makeAppointment(washServiceId);

  const cancelled = await request('PATCH', `/api/v1/appointments/${apptId}/status`, {
    status: 'cancelled',
  }, token);
  assert.equal(cancelled.status, 200);
  assert.equal(await productContentRemaining(shampooId), before, 'zero consumed');
});

test('staff can record the actual amount used (editable actuals)', async () => {
  const before = await productContentRemaining(shampooId);
  const apptId = await makeAppointment(washServiceId);

  const completed = await request('PATCH', `/api/v1/appointments/${apptId}/status`, {
    status: 'completed',
    consumption: [{ productId: String(shampooId), amount: 35 }],
  }, token);
  assert.equal(completed.status, 200);
  assert.equal(before - (await productContentRemaining(shampooId)), 35, 'override amount used');
});

test('holds never deduct; only the finalized sale does', async () => {
  const held = await request('POST', '/api/v1/bills/holds', {
    customerType: 'women',
    billDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'cash',
    services: [],
    addons: [],
    products: [{ id: Number(shampooId), quantity: 1 }],
    discount: 0,
  }, token);
  assert.equal(held.status, 201);
  const heldRemaining = await productContentRemaining(shampooId);

  const finalized = await request('POST', `/api/v1/bills/${held.body.bill.id}/finalize`, undefined, token);
  assert.equal(finalized.status, 200);
  assert.ok(Array.isArray(finalized.body.stockAlerts), 'stockAlerts present');
  assert.ok((await productContentRemaining(shampooId)) < heldRemaining, 'deduction on finalize');
});

test('shortage policy: the sale still posts, deducts what exists, reports the shortage', async () => {
  // Drain to 1 bottle first.
  await request('POST', `/api/v1/inventory/products/${shampooId}/count`, {
    counted: 1, reason: 'shortage fixture drain',
  }, token);

  const bill = await request('POST', '/api/v1/bills', {
    customerType: 'women',
    billDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'cash',
    services: [],
    addons: [],
    products: [{ id: Number(shampooId), quantity: 3 }],
    discount: 0,
  }, token);
  assert.equal(bill.status, 201, 'billing is never blocked by stock');
  assert.equal(Number(bill.body.bill.total), 750);

  const alerts = bill.body.stockAlerts;
  assert.ok(Array.isArray(alerts) && alerts.length === 1, 'shortage reported');
  assert.equal(alerts[0].requested, 3);
  assert.equal(alerts[0].deducted, 1);
  assert.equal(alerts[0].missing, 2);

  const { rows } = await query('SELECT quantity FROM inventory_products WHERE id = $1', [shampooId]);
  assert.equal(Number(rows[0].quantity), 0, 'clamped at zero, never negative');
});

test('wastage and damage are recorded as separate movement types', async () => {
  // The shortage test drained the bottle to zero — restock for this fixture.
  await request('POST', `/api/v1/inventory/products/${shampooId}/adjust`, {
    change: 5, reason: 'Restock for wastage fixture', type: 'Stock In',
  }, token);

  for (const [type, change] of [['Wastage', -1], ['Damage', -1]]) {
    const res = await request('POST', `/api/v1/inventory/products/${shampooId}/adjust`, {
      change, reason: `Fixture ${type.toLowerCase()} entry`, type,
    }, token);
    assert.equal(res.status, 200, `${type} accepted`);
    assert.equal(res.body.movement.type, type);
  }
});

test('recipe CRUD: list, duplicate guard, whole-unit amounts, delete', async () => {
  // A whole-unit product (no content size) needs whole-unit amounts.
  const tube = await request('POST', '/api/v1/inventory/products', productBody({
    name: 'Fixture Tube', usageType: 'service', quantity: '10',
  }), token);
  assert.equal(tube.status, 201);

  const fractional = await request('POST', '/api/v1/inventory/recipes', {
    serviceId: String(cutServiceId), productId: String(tube.body.product.id), amount: 1.5,
  }, token);
  assert.equal(fractional.status, 400, 'whole-unit product rejects fractional amount');

  const created = await request('POST', '/api/v1/inventory/recipes', {
    serviceId: String(cutServiceId), productId: String(tube.body.product.id), amount: 1,
  }, token);
  assert.equal(created.status, 201);

  const duplicate = await request('POST', '/api/v1/inventory/recipes', {
    serviceId: String(cutServiceId), productId: String(tube.body.product.id), amount: 2,
  }, token);
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.code, 'RECIPE_EXISTS');

  const list = await request('GET', `/api/v1/inventory/recipes?serviceId=${cutServiceId}`, undefined, token);
  assert.equal(list.status, 200);
  assert.equal(list.body.recipes.length, 1);
  assert.equal(list.body.recipes[0].unit, 'unit');

  const removed = await request('DELETE', `/api/v1/inventory/recipes/${created.body.recipeId}`, undefined, token);
  assert.equal(removed.status, 200);
});

test('draft products cannot be selected on a bill', async () => {
  const draft = await request('POST', '/api/v1/inventory/products', productBody({
    quantity: '5', isDraft: 'true',
  }), token);
  assert.equal(draft.status, 201);

  const bill = await request('POST', '/api/v1/bills', {
    customerType: 'women',
    billDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'cash',
    services: [],
    addons: [],
    products: [{ id: Number(draft.body.product.id), quantity: 1 }],
    discount: 0,
  }, token);
  assert.equal(bill.status, 400);
  assert.equal(bill.body.code, 'VALIDATION_ERROR');
});

test('another salon cannot consume or see these products (isolation)', async () => {
  const bill = await request('POST', '/api/v1/bills', {
    customerType: 'women',
    billDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'cash',
    services: [],
    addons: [],
    products: [{ id: Number(shampooId), quantity: 1 }],
    discount: 0,
  }, otherToken);
  assert.equal(bill.status, 400, 'foreign product rejected');

  const recipe = await request('POST', '/api/v1/inventory/recipes', {
    serviceId: String(washServiceId), productId: String(shampooId), amount: 5,
  }, otherToken);
  assert.equal(recipe.status, 404, 'foreign service/product not found');

  const products = await request('GET', '/api/v1/inventory/products', undefined, otherToken);
  assert.ok(!products.body.products.some((p) => p.id === String(shampooId)));
});