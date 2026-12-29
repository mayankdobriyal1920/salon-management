// T32 — Reports & dashboard reconciliation.
// Verifies that report/dashboard aggregations reconcile with the underlying
// data (revenue = sum of bills, expenses = sum of expense amounts, etc.).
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
const EMAIL = `reports-owner-${stamp}@example.invalid`;
const RECEPTION_EMAIL = `reports-recep-${stamp}@example.invalid`;
const STAFF_EMAIL = `reports-staff-${stamp}@example.invalid`;
const OTHER_EMAIL = `reports-other-${stamp}@example.invalid`;

let server;
let base;
let token;
let receptionToken;
let staffToken;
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

  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Reports Dashboard Test Salon',
  ]);
  salonId = salon.rows[0].id;

  const otherSalon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Other Reports Salon',
  ]);
  otherSalonId = otherSalon.rows[0].id;

  // Create services
  await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes, is_active)
     VALUES ($1, 'Hair Cut', 500, 30, true)`,
    [salonId],
  );
  await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes, is_active)
     VALUES ($1, 'Beard Trim', 300, 20, true)`,
    [salonId],
  );

  // Create owner user
  const owner = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Reports Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, EMAIL, hash],
  );
  token = signToken(owner.rows[0]);

  // Create receptionist user
  const recep = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Reports Receptionist', $2, $3, 'receptionist') RETURNING id, salon_id, role`,
    [salonId, RECEPTION_EMAIL, hash],
  );
  receptionToken = signToken(recep.rows[0]);

  // Create staff user
  const staff = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Reports Staff', $2, $3, 'staff') RETURNING id, salon_id, role`,
    [salonId, STAFF_EMAIL, hash],
  );
  staffToken = signToken(staff.rows[0]);

  // Create owner in other salon (for isolation)
  const otherOwner = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Other Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [otherSalonId, OTHER_EMAIL, hash],
  );
  otherToken = signToken(otherOwner.rows[0]);

  // Create bills for reconciliation (status='final' is required by check constraint)
  const today = new Date().toISOString().slice(0, 10);

  await query(
    `INSERT INTO bills (salon_id, customer_name, customer_phone, payment_method,
                        subtotal, discount, tax_amount, total, bill_date, status)
     VALUES ($1, 'Bill Customer One', '9876543210', 'cash', 500, 0, 0, 500, $2, 'final')`,
    [salonId, today],
  );
  await query(
    `INSERT INTO bills (salon_id, customer_name, customer_phone, payment_method,
                        subtotal, discount, tax_amount, total, bill_date, status)
     VALUES ($1, 'Bill Customer Two', '9876543211', 'cash', 300, 50, 0, 250, $2, 'final')`,
    [salonId, today],
  );

  // Create expenses (valid categories: 'Other', 'Salon Supplies', 'Inventory Purchase'; payment: 'Cash', 'UPI', 'Bank Transfer')
  await query(
    `INSERT INTO expenses (salon_id, expense_number, title, category, amount,
                          payment_method, expense_date, status)
     VALUES ($1, 'EXP-001', 'Electricity', 'Inventory Purchase', 200, 'Cash', $2, 'paid')`,
    [salonId, today],
  );
  await query(
    `INSERT INTO expenses (salon_id, expense_number, title, category, amount,
                          payment_method, expense_date, status)
     VALUES ($1, 'EXP-002', 'Supplies', 'Salon Supplies', 150, 'UPI', $2, 'paid')`,
    [salonId, today],
  );

  // Create appointments (start_time is NOT NULL)
  await query(
    `INSERT INTO appointments (salon_id, customer_type,
                              appointment_date, start_time, status, total_price, staff_id)
     VALUES ($1, 'women', $2, '10:00', 'completed', 500, NULL)`,
    [salonId, today],
  );

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

test('GET /api/v1/reports returns all 7 datasets with correct structure', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const res = await request(
    'GET',
    `/api/v1/reports?from=${today}&to=${today}`,
    undefined,
    token,
  );
  assert.equal(res.status, 200, `Expected 200, got ${res.status}`);

  const body = res.body;
  assert.ok(body.range, 'Should include range');
  assert.equal(body.range.from, today);
  assert.equal(body.range.to, today);

  // Overview
  assert.ok(body.overview, 'Should include overview');
  assert.ok(typeof body.overview.revenue === 'number');
  assert.ok(typeof body.overview.billCount === 'number');
  assert.ok(typeof body.overview.expenses === 'number');
  assert.ok(typeof body.overview.netProfit === 'number');

  // Sales
  assert.ok(body.sales, 'Should include sales');
  assert.ok(Array.isArray(body.sales.byPaymentMethod));
  assert.ok(Array.isArray(body.sales.topServices));

  // Appointments
  assert.ok(body.appointments, 'Should include appointments');
  assert.ok(Array.isArray(body.appointments.byStatus));

  // Customers
  assert.ok(body.customers, 'Should include customers');
  assert.ok(typeof body.customers.total === 'number');

  // Expenses
  assert.ok(body.expenses, 'Should include expenses');
  assert.ok(Array.isArray(body.expenses.byCategory));

  // Inventory
  assert.ok(body.inventory, 'Should include inventory');
  assert.ok(typeof body.inventory.products === 'number');

  // Staff
  assert.ok(body.staff, 'Should include staff');
  assert.ok(typeof body.staff.activeStaff === 'number');
});

test('Reports reconciliation: revenue equals sum of bill totals', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const res = await request(
    'GET',
    `/api/v1/reports?from=${today}&to=${today}`,
    undefined,
    token,
  );
  assert.equal(res.status, 200);

  // 500 + 250 = 750
  assert.equal(res.body.overview.revenue, 750, 'Revenue should equal sum of bill totals');
  assert.equal(res.body.overview.billCount, 2, 'Should count 2 bills');
});

test('Reports reconciliation: expenses equals sum of expense amounts', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const res = await request(
    'GET',
    `/api/v1/reports?from=${today}&to=${today}`,
    undefined,
    token,
  );
  assert.equal(res.status, 200);

  // 200 + 150 = 350
  assert.equal(res.body.overview.expenses, 350, 'Expenses should equal sum of expense amounts');
});

test('Reports reconciliation: net profit equals revenue minus expenses', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const res = await request(
    'GET',
    `/api/v1/reports?from=${today}&to=${today}`,
    undefined,
    token,
  );
  assert.equal(res.status, 200);

  assert.equal(
    res.body.overview.netProfit,
    res.body.overview.revenue - res.body.overview.expenses,
    'Net profit should equal revenue minus expenses',
  );
});

test('Dashboard returns today snapshot with correct structure', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const res = await request('GET', '/api/v1/dashboard', undefined, token);
  assert.equal(res.status, 200);

  const body = res.body;
  assert.equal(body.today, today);
  assert.ok(body.stats, 'Should include stats');
  assert.ok(typeof body.stats.todayRevenue === 'number');
  assert.ok(typeof body.stats.todayBills === 'number');
  assert.ok(typeof body.stats.todayAppointments === 'number');
  assert.ok(typeof body.stats.todayExpenses === 'number');
  assert.ok(typeof body.stats.lowStock === 'number');
  assert.ok(typeof body.stats.outOfStock === 'number');
  assert.ok(Array.isArray(body.revenueTrend));
  assert.ok(Array.isArray(body.todayAppointments));
  assert.ok(Array.isArray(body.recentBills));
});

test('Dashboard reconciliation: today revenue equals sum of today bills', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const res = await request('GET', '/api/v1/dashboard', undefined, token);
  assert.equal(res.status, 200);

  // 500 + 250 = 750
  assert.equal(res.body.stats.todayRevenue, 750, 'Today revenue should equal sum of today bills');
  assert.equal(res.body.stats.todayBills, 2, 'Should count 2 bills today');
});

test('Dashboard reconciliation: today expenses equals sum of today expenses', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const res = await request('GET', '/api/v1/dashboard', undefined, token);
  assert.equal(res.status, 200);

  // 200 + 150 = 350
  assert.equal(res.body.stats.todayExpenses, 350, 'Today expenses should equal sum of today expenses');
});

test('Role-based access: receptionist can access dashboard', async () => {
  const res = await request('GET', '/api/v1/dashboard', undefined, receptionToken);
  assert.equal(res.status, 200, `Receptionist should access dashboard, got ${res.status}`);
});

test('Role-based access: receptionist cannot access reports', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const res = await request(
    'GET',
    `/api/v1/reports?from=${today}&to=${today}`,
    undefined,
    receptionToken,
  );
  assert.equal(res.status, 403, `Receptionist should be blocked from reports`);
});

test('Role-based access: staff cannot access reports or dashboard', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const reportsRes = await request(
    'GET',
    `/api/v1/reports?from=${today}&to=${today}`,
    undefined,
    staffToken,
  );
  assert.equal(reportsRes.status, 403, 'Staff should be blocked from reports');

  const dashboardRes = await request('GET', '/api/v1/dashboard', undefined, staffToken);
  assert.equal(dashboardRes.status, 403, 'Staff should be blocked from dashboard');
});

test('Tenant isolation: other salon owner cannot see this salon data', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const reportsRes = await request(
    'GET',
    `/api/v1/reports?from=${today}&to=${today}`,
    undefined,
    otherToken,
  );
  assert.equal(reportsRes.status, 200);
  // Other salon has no bills/expenses, so revenue should be 0
  assert.equal(reportsRes.body.overview.revenue, 0, 'Other salon should have 0 revenue');

  const dashboardRes = await request('GET', '/api/v1/dashboard', undefined, otherToken);
  assert.equal(dashboardRes.status, 200);
  assert.equal(dashboardRes.body.stats.todayRevenue, 0, 'Other salon should have 0 today revenue');
});

test('Reports with date range filters correctly', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  // Range that includes today
  const res = await request(
    'GET',
    `/api/v1/reports?from=${yesterday}&to=${today}`,
    undefined,
    token,
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.range.from, yesterday);
  assert.equal(res.body.range.to, today);
  assert.equal(res.body.overview.revenue, 750, 'Revenue should include today bills in range');

  // Range that excludes today
  const res2 = await request(
    'GET',
    `/api/v1/reports?from=${yesterday}&to=${yesterday}`,
    undefined,
    token,
  );
  assert.equal(res2.status, 200);
  assert.equal(res2.body.overview.revenue, 0, 'No bills yesterday, revenue should be 0');
});
