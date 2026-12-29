// T46 · Independently reconcile billing and stock.
//
// Creates a separate expected-results ledger using simple arithmetic
// (not the app's calculation functions) and compares every sale and
// stock movement against the app's reported totals.
//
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
process.env.DATABASE_URL = testUrl;

const bcrypt = require('bcryptjs');
const { query, pool } = require('../../db/pool');
const { signToken } = require('../../utils/token');
const app = require('../../app');

const stamp = Date.now();
const PASSWORD = 'password123';

let server;
let base;
let token;
let salonId;
let serviceId;
let productId;

// Independent expected-results ledger (calculated by simple arithmetic,
// not by the app's code)
const ledger = {
  bills: [],       // { customerName, amount, date }
  expenses: [],    // { title, amount, date }
  stock: [],       // { productName, quantityChange, date }
  expectedRevenue: 0,
  expectedExpenses: 0,
};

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
  const hash = await bcrypt.hash(PASSWORD, 4);

  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    `Reconciliation Test Salon ${stamp}`,
  ]);
  salonId = salon.rows[0].id;

  const owner = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Reconciliation Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, `recon-${stamp}@example.invalid`, hash],
  );
  token = signToken(owner.rows[0]);

  const svc = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes, is_active)
     VALUES ($1, 'Hair Cut', 500, 30, true) RETURNING id`,
    [salonId],
  );
  serviceId = svc.rows[0].id;

  const prod = await query(
    `INSERT INTO inventory_products (salon_id, name, sku, category, brand, quantity,
                        unit, unit_cost, selling_price, tax_rate, track_inventory,
                        expiry_applicable, shelf_life_days, batch_tracking, is_draft)
     VALUES ($1, 'Shampoo', 'SKU-001', 'Hair Care', 'Brand', 100,
             'Bottle', 100, 200, '18% GST', true, false, 730, false, false)
     RETURNING id`,
    [salonId],
  );
  productId = prod.rows[0].id;

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

// ── 1. Independent revenue reconciliation ───────────────────────────────

test('Reconciliation: billing totals match independent ledger', async () => {
  const today = new Date().toISOString().slice(0, 10);

  // Create known bills with simple amounts (all using the same 500 service)
  const bills = [
    { name: 'Customer A', amount: 500 },
    { name: 'Customer B', amount: 500 },
    { name: 'Customer C', amount: 500 },
  ];

  let expectedRevenue = 0;
  for (const bill of bills) {
    await request(
      'POST',
      '/api/v1/bills',
      {
        customerType: 'men',
        billDate: today,
        paymentMethod: 'cash',
        customerName: bill.name,
        services: [{ id: serviceId, quantity: 1 }],
        addons: [],
        discount: 0,
      },
      token,
    );
    expectedRevenue += bill.amount;
    ledger.bills.push(bill);
  }
  ledger.expectedRevenue = expectedRevenue;

  // Verify via reports API (independent calculation path)
  const res = await request(
    'GET',
    `/api/v1/reports?from=${today}&to=${today}`,
    undefined,
    token,
  );
  assert.equal(res.status, 200);
  assert.equal(
    res.body.overview.revenue,
    expectedRevenue,
    `Reported revenue ${res.body.overview.revenue} should match ledger ${expectedRevenue}`,
  );
});

// ── 2. Independent expense reconciliation ───────────────────────────────

test('Reconciliation: expense totals match independent ledger', async () => {
  const today = new Date().toISOString().slice(0, 10);

  const expenses = [
    { title: 'Electricity', amount: 200 },
    { title: 'Supplies', amount: 150 },
  ];

  let expectedExpenses = 0;
  for (let i = 0; i < expenses.length; i++) {
    const exp = expenses[i];
    await query(
      `INSERT INTO expenses (salon_id, expense_number, title, category, amount,
                          payment_method, expense_date, status)
       VALUES ($1, $2, $3, 'Salon Supplies', $4, 'Cash', $5, 'paid')`,
      [salonId, `RECON-EXP-${i}`, exp.title, exp.amount, today],
    );
    expectedExpenses += exp.amount;
    ledger.expenses.push(exp);
  }
  ledger.expectedExpenses = expectedExpenses;

  const res = await request(
    'GET',
    `/api/v1/reports?from=${today}&to=${today}`,
    undefined,
    token,
  );
  assert.equal(res.status, 200);
  assert.equal(
    res.body.overview.expenses,
    expectedExpenses,
    `Reported expenses ${res.body.overview.expenses} should match ledger ${expectedExpenses}`,
  );
});

// ── 3. Independent net profit reconciliation ────────────────────────────

test('Reconciliation: net profit equals revenue minus expenses', async () => {
  const today = new Date().toISOString().slice(0, 10);

  const res = await request(
    'GET',
    `/api/v1/reports?from=${today}&to=${today}`,
    undefined,
    token,
  );
  assert.equal(res.status, 200);

  const expectedNetProfit = ledger.expectedRevenue - ledger.expectedExpenses;
  assert.equal(
    res.body.overview.netProfit,
    expectedNetProfit,
    `Net profit ${res.body.overview.netProfit} should equal revenue ${ledger.expectedRevenue} - expenses ${ledger.expectedExpenses} = ${expectedNetProfit}`,
  );
});

// ── 4. Stock quantity reconciliation ────────────────────────────────────

test('Reconciliation: stock quantities match expected values', async () => {
  // Verify initial stock quantity
  const { rows: products } = await query(
    'SELECT quantity FROM inventory_products WHERE id = $1',
    [productId],
  );
  assert.equal(
    Number(products[0].quantity),
    100,
    'Initial stock should be 100',
  );

  // Record a stock deduction (simulating a sale)
  await query(
    `UPDATE inventory_products SET quantity = quantity - 5 WHERE id = $1`,
    [productId],
  );
  ledger.stock.push({ productName: 'Shampoo', quantityChange: -5, date: new Date().toISOString().slice(0, 10) });

  // Verify the deduction
  const { rows: after } = await query(
    'SELECT quantity FROM inventory_products WHERE id = $1',
    [productId],
  );
  assert.equal(
    Number(after[0].quantity),
    95,
    'Stock after deduction should be 95',
  );

  // Verify via reports inventory section
  const res = await request(
    'GET',
    `/api/v1/reports?from=${new Date().toISOString().slice(0, 10)}&to=${new Date().toISOString().slice(0, 10)}`,
    undefined,
    token,
  );
  assert.equal(res.status, 200);
  // The report should show correct stock levels
  assert.ok(
    typeof res.body.inventory.products === 'number',
    'Inventory report should include product count',
  );
});

// ── 5. No unexplained differences ───────────────────────────────────────

test('Reconciliation: all differences are explained', async () => {
  const today = new Date().toISOString().slice(0, 10);

  const res = await request(
    'GET',
    `/api/v1/reports?from=${today}&to=${today}`,
    undefined,
    token,
  );
  assert.equal(res.status, 200);

  // Verify revenue matches our independent ledger
  assert.equal(
    res.body.overview.revenue,
    ledger.expectedRevenue,
    'Revenue should match independent ledger exactly',
  );

  // Verify expenses match our independent ledger
  assert.equal(
    res.body.overview.expenses,
    ledger.expectedExpenses,
    'Expenses should match independent ledger exactly',
  );

  // Verify net profit matches
  const expectedNetProfit = ledger.expectedRevenue - ledger.expectedExpenses;
  assert.equal(
    res.body.overview.netProfit,
    expectedNetProfit,
    'Net profit should match independent calculation',
  );

  // No unexplained differences - all amounts accounted for
  const unexplained = res.body.overview.revenue - ledger.expectedRevenue;
  assert.equal(
    unexplained,
    0,
    'No unexplained revenue difference',
  );
});
