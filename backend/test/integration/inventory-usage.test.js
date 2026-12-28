// T24 — retail and salon-use stock: usage types, pack conversion, the
// dual-unit count (two 500 ml bottles = 1,000 ml), and quick stock counts
// that record before, after, reason and worker. Incompatible units cannot
// be mixed or half-specified.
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
const EMAIL = `inv-owner-${stamp}@example.invalid`;
const OTHER_EMAIL = `inv-other-${stamp}@example.invalid`;
const OWNER_NAME = 'Inventory Tester';

let server;
let base;
let token;
let otherToken;
let salonId;
let otherSalonId;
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

// Product fields arrive as strings (the API is multipart-first; JSON with
// string values is equivalent for validation purposes).
function productBody(overrides = {}) {
  seq += 1;
  return {
    name: `Fixture Product ${seq}`,
    sku: `INV-T24-${stamp}-${seq}`,
    category: 'Hair Care',
    brand: 'FixtureBrand',
    quantity: '0',
    unit: 'Bottle',
    ...overrides,
  };
}

before(async () => {
  const hash = await bcrypt.hash('password123', 4);

  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Inventory Usage Test Salon',
  ]);
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, 'owner') RETURNING id, salon_id, role`,
    [salonId, OWNER_NAME, EMAIL, hash],
  );
  token = signToken(user.rows[0]);

  const otherSalon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Inventory Other Salon',
  ]);
  otherSalonId = otherSalon.rows[0].id;
  const otherUser = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Other Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [otherSalonId, OTHER_EMAIL, hash],
  );
  otherToken = signToken(otherUser.rows[0]);

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

test('usage types, content size and pack conversion are captured and derived', async () => {
  // A 500 ml bottle sold retail, packed 12 per case, 2 in stock.
  const created = await request('POST', '/api/v1/inventory/products', productBody({
    usageType: 'sell',
    contentQuantity: '500',
    contentUnit: 'ml',
    packSize: '12',
    quantity: '2',
  }), token);
  assert.equal(created.status, 201);
  const product = created.body.product;
  assert.equal(product.usageType, 'sell');
  assert.equal(product.contentQuantity, 500);
  assert.equal(product.contentUnit, 'ml');
  assert.equal(product.packSize, 12);
  // Two 500 ml bottles equal 1,000 ml — bottle and millilitre counts agree
  // because both derive from the same row.
  assert.equal(product.quantity, 2);
  assert.equal(product.contentTotal, 1000);
  assert.equal(product.packs, 0);
  assert.equal(product.looseUnits, 2);

  // Opening stock is recorded with before/after and the worker (T24).
  const movement = created.body.movement;
  assert.equal(movement.stockBefore, 0);
  assert.equal(movement.stockAfter, 2);
  assert.equal(movement.worker, OWNER_NAME);

  // 'service' and 'both' are accepted.
  for (const usageType of ['service', 'both']) {
    const res = await request('POST', '/api/v1/inventory/products', productBody({
      usageType,
    }), token);
    assert.equal(res.status, 201);
    assert.equal(res.body.product.usageType, usageType);
  }

  // Pack conversion: 26 units at 12 per pack = 2 packs + 2 loose.
  const packed = await request('POST', '/api/v1/inventory/products', productBody({
    packSize: '12',
    quantity: '26',
  }), token);
  assert.equal(packed.body.product.packs, 2);
  assert.equal(packed.body.product.looseUnits, 2);
});

test('a 1 L product keeps its own ml/l count — incompatible units are not mixed', async () => {
  const litre = await request('POST', '/api/v1/inventory/products', productBody({
    contentQuantity: '1',
    contentUnit: 'l',
    quantity: '1',
  }), token);
  assert.equal(litre.status, 201);
  // The litre bottle reads as 1 l — never silently merged with the 500 ml
  // product's millilitre count (no shared aggregation exists).
  assert.equal(litre.body.product.contentTotal, 1);
  assert.equal(litre.body.product.contentUnit, 'l');

  // A product without content size has no ml count at all.
  const plain = await request('POST', '/api/v1/inventory/products', productBody({
    quantity: '5',
  }), token);
  assert.equal(plain.status, 201);
  assert.equal(plain.body.product.contentTotal, null);
  assert.equal(plain.body.product.contentUnit, null);
});

test('half-specified or invalid content sizes are rejected', async () => {
  const qtyOnly = await request('POST', '/api/v1/inventory/products', productBody({
    contentQuantity: '500',
  }), token);
  assert.equal(qtyOnly.status, 400);

  const unitOnly = await request('POST', '/api/v1/inventory/products', productBody({
    contentUnit: 'ml',
  }), token);
  assert.equal(unitOnly.status, 400);

  const badUnit = await request('POST', '/api/v1/inventory/products', productBody({
    contentQuantity: '500',
    contentUnit: 'piece',
  }), token);
  assert.equal(badUnit.status, 400);

  const badUsage = await request('POST', '/api/v1/inventory/products', productBody({
    usageType: 'gift',
  }), token);
  assert.equal(badUsage.status, 400);
});

test('quick stock count records before, after, reason and worker', async () => {
  const created = await request('POST', '/api/v1/inventory/products', productBody({
    quantity: '2',
  }), token);
  const id = created.body.product.id;

  const counted = await request('POST', `/api/v1/inventory/products/${id}/count`, {
    counted: 7,
    reason: 'Shelf count found 5 more than the system',
  }, token);
  assert.equal(counted.status, 200);
  assert.equal(counted.body.product.quantity, 7);

  const movement = counted.body.movement;
  assert.equal(movement.stockBefore, 2, 'before recorded');
  assert.equal(movement.stockAfter, 7, 'after recorded');
  assert.equal(movement.change, 5);
  assert.equal(movement.reason, 'Shelf count found 5 more than the system');
  assert.equal(movement.worker, OWNER_NAME, 'worker recorded');
  assert.equal(movement.type, 'Adjustment');

  // Counting the current stock changes nothing.
  const same = await request('POST', `/api/v1/inventory/products/${id}/count`, {
    counted: 7,
    reason: 'verification pass',
  }, token);
  assert.equal(same.status, 200);
  assert.equal(same.body.movement, null);
  assert.equal(same.body.product.quantity, 7);
});

test('count input is validated', async () => {
  const created = await request('POST', '/api/v1/inventory/products', productBody(), token);
  const id = created.body.product.id;

  for (const bad of [
    { counted: -1, reason: 'negative' },
    { counted: 1.5, reason: 'fractional' },
    { counted: 'abc', reason: 'not a number' },
    { counted: 3 },                       // missing reason
    { counted: 3, reason: '   ' },        // blank reason
    { counted: 3, reason: 'x'.repeat(301) },
  ]) {
    const res = await request('POST', `/api/v1/inventory/products/${id}/count`, bad, token);
    assert.equal(res.status, 400, `${JSON.stringify(bad)} must be rejected`);
  }
});

test('movements list exposes before/after and the worker', async () => {
  const created = await request('POST', '/api/v1/inventory/products', productBody({
    quantity: '10',
  }), token);
  const id = created.body.product.id;
  await request('POST', `/api/v1/inventory/products/${id}/count`, {
    counted: 4, reason: 'post-count correction',
  }, token);

  const list = await request('GET', '/api/v1/inventory/movements', undefined, token);
  assert.equal(list.status, 200);
  const row = list.body.movements.find((m) => m.productId === id);
  assert.ok(row, 'movement present');
  assert.equal(row.stockBefore, 10);
  assert.equal(row.stockAfter, 4);
  assert.equal(row.worker, OWNER_NAME);
});

test('adjustments also record before and the worker', async () => {
  const created = await request('POST', '/api/v1/inventory/products', productBody({
    quantity: '7',
  }), token);
  const id = created.body.product.id;

  const adjusted = await request('POST', `/api/v1/inventory/products/${id}/adjust`, {
    change: -3, reason: 'Broken bottle', type: 'Adjustment',
  }, token);
  assert.equal(adjusted.status, 200);
  assert.equal(adjusted.body.movement.stockBefore, 7);
  assert.equal(adjusted.body.movement.stockAfter, 4);
  assert.equal(adjusted.body.movement.worker, OWNER_NAME);
});

test('another salon cannot count or see these products (404)', async () => {
  const created = await request('POST', '/api/v1/inventory/products', productBody({
    quantity: '5',
  }), token);
  const id = created.body.product.id;

  const cross = await request('POST', `/api/v1/inventory/products/${id}/count`, {
    counted: 99, reason: 'hostile recount',
  }, otherToken);
  assert.equal(cross.status, 404);

  const list = await request('GET', '/api/v1/inventory/products', undefined, otherToken);
  assert.ok(!list.body.products.some((p) => p.id === id));
});