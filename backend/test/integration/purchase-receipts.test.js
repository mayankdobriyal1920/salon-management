// T26 — receive partial purchases and reorder. Proves the checklist checks:
//   order 10, receive 4, REPLAY that receipt, then receive 6 → the increase
//   is ten (the A04 double-receipt defect class is impossible).
// Plus: status pending → partially_received → completed, explicit
// over-receipt handling, delivery vs payment separation, receipt audit
// trail, low-stock/expiry filters, reorder list clearing after restock,
// and the simple Stock In shortcut.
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
const EMAIL = `po-owner-${stamp}@example.invalid`;
const OTHER_EMAIL = `po-other-${stamp}@example.invalid`;
const OWNER_NAME = 'PO Tester';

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

async function productQuantity(productId) {
  const { rows } = await query('SELECT quantity FROM inventory_products WHERE id = $1', [productId]);
  return Number(rows[0].quantity);
}

/** Create a product fixture directly. */
async function makeProduct(overrides = {}) {
  seq += 1;
  const { rows } = await query(
    `INSERT INTO inventory_products
       (salon_id, name, sku, category, brand, quantity, unit, reorder_level,
        reorder_quantity, selling_price, expiry_date, expiry_applicable)
     VALUES ($1, $2, $3, 'Hair Care', 'FixtureBrand', $4, 'Bottle', $5, $6, 250, $7, $8)
     RETURNING id`,
    [salonId,
      overrides.name || `PO Product ${seq}`,
      overrides.sku || `INV-T26-${stamp}-${seq}`,
      overrides.quantity ?? 0,
      overrides.reorderLevel ?? 0,
      overrides.reorderQuantity ?? 0,
      overrides.expiryDate ?? null,
      overrides.expiryApplicable ?? false],
  );
  return String(rows[0].id);
}

/** Create a pending purchase order fixture (10 units of a product). */
async function makeOrder(productId, { quantity = 10, totalAmount = 1000, status = 'pending' } = {}) {
  seq += 1;
  const order = await query(
    `INSERT INTO purchase_orders (salon_id, po_number, expected_date, supplier, status, total_amount)
     VALUES ($1, $2, CURRENT_DATE + 7, 'Fixture Supplier', $3, $4) RETURNING id`,
    [salonId, `PO26-${stamp}-${seq}`.slice(0, 24), status, totalAmount],
  );
  const orderId = order.rows[0].id;
  await query(
    `INSERT INTO purchase_order_items
       (purchase_order_id, product_id, product_name, sku, unit, quantity, received_quantity, unit_price, total_price)
     VALUES ($1, $2, 'PO Product', 'SKU', 'Bottle', $3, 0, 100, $4)`,
    [orderId, productId, quantity, totalAmount],
  );
  return String(orderId);
}

before(async () => {
  const hash = await bcrypt.hash('password123', 4);

  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Purchase Receipt Test Salon',
  ]);
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, 'owner') RETURNING id, salon_id, role`,
    [salonId, OWNER_NAME, EMAIL, hash],
  );
  token = signToken(user.rows[0]);

  const otherSalon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'PO Other Salon',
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

test('A04/E06: receive 4, replay, receive 6 — the increase is exactly ten', async () => {
  const productId = await makeProduct({ quantity: 2 }); // opening 2
  const orderId = await makeOrder(productId);

  // Receive 4 against reference R1.
  const first = await request('POST', `/api/v1/inventory/purchase-orders/${orderId}/receive`, {
    items: [{ productId: Number(productId), quantity: 4 }],
    receiptRef: `R1-${stamp}`,
  }, token);
  assert.equal(first.status, 200);
  assert.equal(first.body.replay, false);
  assert.equal(await productQuantity(productId), 6);
  assert.equal(first.body.order.storedStatus, 'partially_received');
  assert.equal(first.body.order.received, 4);

  // Replay the SAME receipt reference — nothing changes.
  const replay = await request('POST', `/api/v1/inventory/purchase-orders/${orderId}/receive`, {
    items: [{ productId: Number(productId), quantity: 4 }],
    receiptRef: `R1-${stamp}`,
  }, token);
  assert.equal(replay.status, 200);
  assert.equal(replay.body.replay, true);
  assert.equal(replay.body.receipt.id, first.body.receipt.id);
  assert.equal(await productQuantity(productId), 6, 'replay adds nothing');

  // Receive the remaining 6.
  const second = await request('POST', `/api/v1/inventory/purchase-orders/${orderId}/receive`, {
    items: [{ productId: Number(productId), quantity: 6 }],
    receiptRef: `R2-${stamp}`,
  }, token);
  assert.equal(second.status, 200);
  assert.equal(second.body.replay, false);
  assert.equal(await productQuantity(productId), 12, '2 + 4 + 6 = 12 (increase of ten)');
  assert.equal(second.body.order.storedStatus, 'completed');
  assert.equal(second.body.order.received, 10);
});

test('E06 arithmetic: opening 2 + 4 received − 1 wasted + 6 received = 11, duplicates add zero', async () => {
  const productId = await makeProduct({ quantity: 2 });
  const orderId = await makeOrder(productId, { quantity: 10 });

  await request('POST', `/api/v1/inventory/purchase-orders/${orderId}/receive`, {
    items: [{ productId: Number(productId), quantity: 4 }],
    receiptRef: `E06A-${stamp}`,
  }, token);
  // Waste one bottle (T25 movement type).
  await request('POST', `/api/v1/inventory/products/${productId}/adjust`, {
    change: -1, reason: 'E06 wastage', type: 'Wastage',
  }, token);
  await request('POST', `/api/v1/inventory/purchase-orders/${orderId}/receive`, {
    items: [{ productId: Number(productId), quantity: 6 }],
    receiptRef: `E06B-${stamp}`,
  }, token);
  assert.equal(await productQuantity(productId), 11, '2 + 4 − 1 + 6 = 11');

  // Duplicate receipt of the first delivery adds zero.
  const dup = await request('POST', `/api/v1/inventory/purchase-orders/${orderId}/receive`, {
    items: [{ productId: Number(productId), quantity: 4 }],
    receiptRef: `E06A-${stamp}`,
  }, token);
  assert.equal(dup.body.replay, true);
  assert.equal(await productQuantity(productId), 11);
});

test('over-receipt is rejected unless explicitly allowed', async () => {
  const productId = await makeProduct({ quantity: 0 });
  const orderId = await makeOrder(productId, { quantity: 5 });

  const excess = await request('POST', `/api/v1/inventory/purchase-orders/${orderId}/receive`, {
    items: [{ productId: Number(productId), quantity: 7 }],
  }, token);
  assert.equal(excess.status, 409);
  assert.equal(excess.body.code, 'OVER_RECEIPT');
  assert.equal(await productQuantity(productId), 0, 'nothing received on rejection');

  const allowed = await request('POST', `/api/v1/inventory/purchase-orders/${orderId}/receive`, {
    items: [{ productId: Number(productId), quantity: 7 }],
    allowOverReceipt: true,
    receiptRef: `OVER-${stamp}`,
  }, token);
  assert.equal(allowed.status, 200);
  assert.equal(allowed.body.receipt.overReceipt, true, 'receipt flagged');
  assert.equal(await productQuantity(productId), 7, 'excess recorded explicitly');
  const { rows } = await query(
    'SELECT received_quantity, quantity FROM purchase_order_items WHERE purchase_order_id = $1',
    [orderId],
  );
  assert.equal(Number(rows[0].received_quantity), 7);
  assert.equal(Number(rows[0].quantity), 5);
});

test('delivery is separate from payment (supplier payments link via T22)', async () => {
  const productId = await makeProduct({ quantity: 0 });
  const orderId = await makeOrder(productId, { quantity: 10, totalAmount: 1000 });

  // Deliver everything — payment status stays 'unpaid'.
  const received = await request('POST', `/api/v1/inventory/purchase-orders/${orderId}/receive`, {
    receiptRef: `PAYA-${stamp}`,
  }, token);
  assert.equal(received.body.order.paymentStatus, 'unpaid');
  assert.equal(received.body.order.outstanding, 1000);

  // Pay half via a linked supplier-payment expense (never an expense total).
  const half = await request('POST', '/api/v1/expenses', {
    expenseNumber: `EXP-PO-${stamp}`,
    title: 'PO partial payment',
    category: 'Inventory Purchase',
    amount: 500,
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Bank Transfer',
    status: 'paid',
    entryType: 'supplier_payment',
    purchaseOrderId: String(orderId),
  }, token);
  assert.equal(half.status, 201);

  const list = await request('GET', '/api/v1/inventory/purchase-orders', undefined, token);
  const order = list.body.orders.find((o) => o.id === orderId);
  assert.equal(order.paymentStatus, 'partial');
  assert.equal(order.paidTotal, 500);
  assert.equal(order.outstanding, 500);

  // Settle the rest.
  await request('POST', '/api/v1/expenses', {
    expenseNumber: `EXP-PO2-${stamp}`,
    title: 'PO final payment',
    category: 'Inventory Purchase',
    amount: 500,
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Bank Transfer',
    status: 'paid',
    entryType: 'supplier_payment',
    purchaseOrderId: String(orderId),
  }, token);
  const after = await request('GET', '/api/v1/inventory/purchase-orders', undefined, token);
  const settled = after.body.orders.find((o) => o.id === orderId);
  assert.equal(settled.paymentStatus, 'paid');
  assert.equal(settled.outstanding, 0);

  // Supplier payments never pollute expense classification (T22).
  const expenses = await request('GET', '/api/v1/expenses', undefined, token);
  assert.equal(expenses.body.summary.total, 0, 'supplier payments are not expenses');
});

test('receipt history records who received what, with lines', async () => {
  const productId = await makeProduct({ quantity: 0 });
  const orderId = await makeOrder(productId, { quantity: 4 });
  await request('POST', `/api/v1/inventory/purchase-orders/${orderId}/receive`, {
    items: [{ productId: Number(productId), quantity: 2 }],
    receiptRef: `H1-${stamp}`,
    note: 'Morning delivery',
  }, token);
  await request('POST', `/api/v1/inventory/purchase-orders/${orderId}/receive`, {
    items: [{ productId: Number(productId), quantity: 2 }],
    receiptRef: `H2-${stamp}`,
  }, token);

  const history = await request('GET', `/api/v1/inventory/purchase-orders/${orderId}/receipts`, undefined, token);
  assert.equal(history.status, 200);
  assert.equal(history.body.receipts.length, 2);
  const first = history.body.receipts.find((r) => r.receiptRef === `H1-${stamp}`);
  assert.equal(first.receivedBy, OWNER_NAME);
  assert.equal(first.note, 'Morning delivery');
  assert.equal(first.lines.length, 1);
  assert.equal(first.lines[0].quantity, 2);
});

test('low-stock filter and reorder list clear after restock', async () => {
  const productId = await makeProduct({
    quantity: 3, reorderLevel: 5, reorderQuantity: 8,
  });

  const filtered = await request('GET', '/api/v1/inventory/products?lowStock=true', undefined, token);
  assert.ok(filtered.body.products.some((p) => p.id === productId), 'low-stock filter includes it');

  const reorder = await request('GET', '/api/v1/inventory/reorder-list', undefined, token);
  const row = reorder.body.products.find((p) => p.id === productId);
  assert.ok(row, 'reorder list includes it');
  assert.equal(row.lowBy, 2);
  assert.equal(row.suggestedOrder, 8, 'reorder_quantity is the suggestion');

  // Restock above the level via the Stock In shortcut → alert clears.
  const stocked = await request('POST', `/api/v1/inventory/products/${productId}/stock-in`, {
    quantity: 5,
  }, token);
  assert.equal(stocked.status, 200);
  assert.equal(stocked.body.received, 5);
  assert.equal(await productQuantity(productId), 8);

  const after = await request('GET', '/api/v1/inventory/reorder-list', undefined, token);
  assert.ok(!after.body.products.some((p) => p.id === productId), 'alert cleared after restock');
});

test('stock-in shortcut validates quantity', async () => {
  const productId = await makeProduct({ quantity: 1 });
  for (const bad of [{ quantity: 0 }, { quantity: -2 }, { quantity: 1.5 }, {}]) {
    const res = await request('POST', `/api/v1/inventory/products/${productId}/stock-in`, bad, token);
    assert.equal(res.status, 400, `${JSON.stringify(bad)} must be rejected`);
  }
});

test('expiry filter finds products nearing expiry', async () => {
  const soon = await makeProduct({
    quantity: 4, expiryDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
    expiryApplicable: true,
  });
  const plain = await makeProduct({ quantity: 4 });

  const within15 = await request('GET', '/api/v1/inventory/products?expiringWithinDays=15', undefined, token);
  assert.ok(within15.body.products.some((p) => p.id === soon));
  assert.ok(!within15.body.products.some((p) => p.id === plain));

  const within5 = await request('GET', '/api/v1/inventory/products?expiringWithinDays=5', undefined, token);
  assert.ok(!within5.body.products.some((p) => p.id === soon), 'beyond window excluded');
});

test('completed/cancelled orders cannot be received; foreign orders 404', async () => {
  const productId = await makeProduct({ quantity: 0 });

  const completed = await makeOrder(productId, { status: 'completed' });
  const done = await request('POST', `/api/v1/inventory/purchase-orders/${completed}/receive`, undefined, token);
  assert.equal(done.status, 400);
  assert.equal(done.body.code, 'ORDER_NOT_RECEIVABLE');

  // Foreign order.
  const otherOrder = await query(
    `INSERT INTO purchase_orders (salon_id, po_number, expected_date, supplier, status)
     VALUES ($1, $2, CURRENT_DATE + 7, 'Other', 'pending') RETURNING id`,
    [otherSalonId, `PO26-X-${stamp}`.slice(0, 24)],
  );
  const foreign = await request(
    'POST', `/api/v1/inventory/purchase-orders/${otherOrder.rows[0].id}/receive`, undefined, token,
  );
  assert.equal(foreign.status, 404);

  const foreignHistory = await request(
    'GET', `/api/v1/inventory/purchase-orders/${otherOrder.rows[0].id}/receipts`, undefined, token,
  );
  assert.equal(foreignHistory.status, 404);
});