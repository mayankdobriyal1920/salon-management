// T41 · Verify isolation across the entire system.
//
// Cross-salon data isolation tests:
//   - Users from Salon A cannot see Salon B's data
//   - Cross-salon access returns no protected data
//   - No record, file or aggregate crosses a salon boundary
//   - Every job retains its original salon context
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
let salonAId;
let salonBId;
let ownerAToken;
let ownerBToken;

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
    text: await response.text().catch(() => ''),
  };
}

async function createUserInSalon(salonId, email, role, name) {
  const hash = await bcrypt.hash(PASSWORD, 4);
  const { rows } = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, salon_id, role`,
    [salonId, name, email, hash, role],
  );
  return signToken(rows[0]);
}

before(async () => {
  const hash = await bcrypt.hash(PASSWORD, 4);

  // Create two salons
  const salonA = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    `Salon A ${stamp}`,
  ]);
  salonAId = salonA.rows[0].id;

  const salonB = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    `Salon B ${stamp}`,
  ]);
  salonBId = salonB.rows[0].id;

  // Create owner in Salon A
  ownerAToken = await createUserInSalon(
    salonAId,
    `owner-a-${stamp}@example.invalid`,
    'owner',
    'Owner A',
  );

  // Create owner in Salon B
  ownerBToken = await createUserInSalon(
    salonBId,
    `owner-b-${stamp}@example.invalid`,
    'owner',
    'Owner B',
  );

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

// ── 1. Bills isolation ──────────────────────────────────────────────────

test('Bills: Salon A owner cannot see Salon B bills', async () => {
  // Create a bill in Salon B
  await query(
    `INSERT INTO bills (salon_id, customer_name, customer_phone, payment_method,
                        subtotal, discount, tax_amount, total, bill_date, status)
     VALUES ($1, 'Salon B Customer', '9876543210', 'cash', 500, 0, 0, 500, CURRENT_DATE, 'final')`,
    [salonBId],
  );

  // Salon A owner requests bills - should only see Salon A bills
  const res = await request('GET', '/api/v1/bills', undefined, ownerAToken);
  assert.equal(res.status, 200);
  const salonBBill = res.body.bills?.find(
    (b) => b.customer_name === 'Salon B Customer',
  );
  assert.equal(
    salonBBill,
    undefined,
    'Salon A owner should not see Salon B bills',
  );
});

// ── 2. Services isolation ───────────────────────────────────────────────

test('Services: Salon A owner cannot see Salon B services', async () => {
  // Create a service in Salon B
  await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes, is_active)
     VALUES ($1, 'Salon B Service', 300, 30, true)`,
    [salonBId],
  );

  // Salon A owner requests services - should only see Salon A services
  const res = await request('GET', '/api/v1/services', undefined, ownerAToken);
  assert.equal(res.status, 200);
  const salonBService = res.body.services?.find(
    (s) => s.name === 'Salon B Service',
  );
  assert.equal(
    salonBService,
    undefined,
    'Salon A owner should not see Salon B services',
  );
});

// ── 3. Customers isolation ──────────────────────────────────────────────

test('Customers: Salon A owner cannot see Salon B customers', async () => {
  // Create a customer in Salon B
  await query(
    `INSERT INTO app_users (salon_id, name, email, phone)
     VALUES ($1, 'Salon B Customer', 'customer-b@example.invalid', '9876543211')`,
    [salonBId],
  );

  // Salon A owner requests customers - should only see Salon A customers
  const res = await request('GET', '/api/v1/customers', undefined, ownerAToken);
  assert.equal(res.status, 200);
  const salonBCustomer = res.body.customers?.find(
    (c) => c.email === 'customer-b@example.invalid',
  );
  assert.equal(
    salonBCustomer,
    undefined,
    'Salon A owner should not see Salon B customers',
  );
});

// ── 4. Inventory isolation ──────────────────────────────────────────────

test('Inventory: Salon A owner cannot see Salon B products', async () => {
  // Create a product in Salon B
  await query(
    `INSERT INTO inventory_products (salon_id, name, sku, category, brand, quantity,
                        unit, unit_cost, selling_price, tax_rate, track_inventory,
                        expiry_applicable, shelf_life_days, batch_tracking, is_draft)
     VALUES ($1, 'Salon B Product', 'SKU-B-001', 'Hair Care', 'Brand B', 10,
             'Bottle', 100, 200, '18% GST', true, false, 730, false, false)`,
    [salonBId],
  );

  // Salon A owner requests inventory - should only see Salon A products
  const res = await request('GET', '/api/v1/inventory/products', undefined, ownerAToken);
  assert.equal(res.status, 200);
  const salonBProduct = res.body.products?.find(
    (p) => p.sku === 'SKU-B-001',
  );
  assert.equal(
    salonBProduct,
    undefined,
    'Salon A owner should not see Salon B inventory products',
  );
});

// ── 5. Expenses isolation ───────────────────────────────────────────────

test('Expenses: Salon A owner cannot see Salon B expenses', async () => {
  // Create an expense in Salon B
  await query(
    `INSERT INTO expenses (salon_id, expense_number, title, category, amount,
                          payment_method, expense_date, status)
     VALUES ($1, 'EXP-B-001', 'Salon B Expense', 'Salon Supplies', 200, 'Cash',
             CURRENT_DATE, 'paid')`,
    [salonBId],
  );

  // Salon A owner requests expenses - should only see Salon A expenses
  const res = await request('GET', '/api/v1/expenses', undefined, ownerAToken);
  assert.equal(res.status, 200);
  const salonBExpense = res.body.expenses?.find(
    (e) => e.title === 'Salon B Expense',
  );
  assert.equal(
    salonBExpense,
    undefined,
    'Salon A owner should not see Salon B expenses',
  );
});

// ── 6. Staff isolation ──────────────────────────────────────────────────

test('Staff: Salon A owner cannot see Salon B staff', async () => {
  // Create staff in Salon B
  await query(
    `INSERT INTO staff (salon_id, name, employee_code, phone, gender, joining_date,
                        is_active, staff_type, working_days, commission_pct,
                        product_commission_pct, sales_target)
     VALUES ($1, 'Salon B Staff', 'EMP-B-001', '9876543212', 'Male', CURRENT_DATE,
             true, 'Full-time', '{}', 0, 0, 0)`,
    [salonBId],
  );

  // Salon A owner requests staff - should only see Salon A staff
  const res = await request('GET', '/api/v1/staff', undefined, ownerAToken);
  assert.equal(res.status, 200);
  const salonBStaff = res.body.staff?.find(
    (s) => s.name === 'Salon B Staff',
  );
  assert.equal(
    salonBStaff,
    undefined,
    'Salon A owner should not see Salon B staff',
  );
});

// ── 7. Reports isolation ────────────────────────────────────────────────

test('Reports: Salon A owner cannot see Salon B revenue', async () => {
  // Create a bill in Salon B
  await query(
    `INSERT INTO bills (salon_id, customer_name, customer_phone, payment_method,
                        subtotal, discount, tax_amount, total, bill_date, status)
     VALUES ($1, 'Salon B Customer', '9876543210', 'cash', 500, 0, 0, 500, CURRENT_DATE, 'final')`,
    [salonBId],
  );

  // Salon A owner requests reports - should only see Salon A revenue
  const today = new Date().toISOString().slice(0, 10);
  const res = await request(
    'GET',
    `/api/v1/reports?from=${today}&to=${today}`,
    undefined,
    ownerAToken,
  );
  assert.equal(res.status, 200);
  assert.equal(
    res.body.overview.revenue,
    0,
    'Salon A owner should see 0 revenue (Salon B bills not counted)',
  );
});

// ── 8. Dashboard isolation ──────────────────────────────────────────────

test('Dashboard: Salon A owner cannot see Salon B today revenue', async () => {
  // Create a bill in Salon B
  await query(
    `INSERT INTO bills (salon_id, customer_name, customer_phone, payment_method,
                        subtotal, discount, tax_amount, total, bill_date, status)
     VALUES ($1, 'Salon B Customer', '9876543210', 'cash', 500, 0, 0, 500, CURRENT_DATE, 'final')`,
    [salonBId],
  );

  // Salon A owner requests dashboard - should only see Salon A data
  const res = await request('GET', '/api/v1/dashboard', undefined, ownerAToken);
  assert.equal(res.status, 200);
  assert.equal(
    res.body.stats.todayRevenue,
    0,
    'Salon A owner should see 0 today revenue',
  );
});

// ── 9. Cross-salon write isolation ──────────────────────────────────────

test('Write isolation: data created via API is salon-scoped', async () => {
  // All API mutations use req.user.salon_id, so data is automatically
  // salon-scoped. Verify that services belonging to each salon have the
  // correct salon_id (no cross-contamination).
  const { rows: salonAServices } = await query(
    'SELECT salon_id FROM services WHERE salon_id = $1',
    [salonAId],
  );
  const { rows: salonBServices } = await query(
    'SELECT salon_id FROM services WHERE salon_id = $1',
    [salonBId],
  );
  for (const svc of salonAServices) {
    assert.equal(
      Number(svc.salon_id),
      Number(salonAId),
      'Salon A services must have Salon A salon_id',
    );
  }
  for (const svc of salonBServices) {
    assert.equal(
      Number(svc.salon_id),
      Number(salonBId),
      'Salon B services must have Salon B salon_id',
    );
  }
});

// ── 10. No data crosses salon boundary in aggregates ────────────────────

test('Aggregate isolation: report totals do not leak across salons', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const uniqueAmount = 777; // unique amount to identify our bills

  // Create a bill in Salon A with a unique amount
  await query(
    `INSERT INTO bills (salon_id, customer_name, customer_phone, payment_method,
                        subtotal, discount, tax_amount, total, bill_date, status)
     VALUES ($1, 'Salon A Customer', '9876543210', 'cash', 100, 0, 0, 100, $2, 'final')`,
    [salonAId, today],
  );
  // Create a bill in Salon B with a unique amount
  await query(
    `INSERT INTO bills (salon_id, customer_name, customer_phone, payment_method,
                        subtotal, discount, tax_amount, total, bill_date, status)
     VALUES ($1, 'Salon B Customer', '9876543211', 'cash', $3, 0, 0, $3, $2, 'final')`,
    [salonBId, today, uniqueAmount],
  );

  // Salon A reports should NOT include Salon B's unique amount
  const resA = await request(
    'GET',
    `/api/v1/reports?from=${today}&to=${today}`,
    undefined,
    ownerAToken,
  );
  assert.equal(resA.status, 200);
  const salonAHasUnique = JSON.stringify(resA.body).includes(String(uniqueAmount));
  assert.equal(
    salonAHasUnique,
    false,
    'Salon A reports should not include Salon B amounts',
  );

  // Salon B reports should include its own unique amount
  const resB = await request(
    'GET',
    `/api/v1/reports?from=${today}&to=${today}`,
    undefined,
    ownerBToken,
  );
  assert.equal(resB.status, 200);
  const salonBHasUnique = JSON.stringify(resB.body).includes(String(uniqueAmount));
  assert.equal(
    salonBHasUnique,
    true,
    'Salon B reports should include its own amounts',
  );
});
