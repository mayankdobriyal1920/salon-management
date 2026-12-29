// T44 · Audit database integrity and simultaneous edits.
//
// Verifies:
//   - Concurrent saves don't cause lost edits or orphan rows
//   - Concurrent same-slot appointments are handled gracefully
//   - Transaction rollback leaves no partial data
//   - Duplicate invoice numbers are prevented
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
    `DB Integrity Test Salon ${stamp}`,
  ]);
  salonId = salon.rows[0].id;

  const owner = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'DB Integrity Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, `db-integrity-${stamp}@example.invalid`, hash],
  );
  token = signToken(owner.rows[0]);

  const svc = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes, is_active)
     VALUES ($1, 'Integrity Service', 500, 30, true) RETURNING id`,
    [salonId],
  );
  serviceId = svc.rows[0].id;

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

// ── 1. Concurrent bill creation doesn't double-post ─────────────────────

test('Concurrency: concurrent bill creation creates unique bills', async () => {
  const today = new Date().toISOString().slice(0, 10);

  // Fire 5 concurrent bill creation requests
  const promises = [];
  for (let i = 0; i < 5; i++) {
    promises.push(
      request(
        'POST',
        '/api/v1/bills',
        {
          customerType: 'men',
          billDate: today,
          paymentMethod: 'cash',
          customerName: `Concurrent Customer ${i}`,
          services: [{ id: serviceId, quantity: 1 }],
          addons: [],
          discount: 0,
        },
        token,
      ),
    );
  }

  const results = await Promise.all(promises);

  // All should succeed
  const successCount = results.filter((r) => r.status === 201).length;
  assert.equal(
    successCount,
    5,
    `All 5 concurrent bill creations should succeed, got ${successCount}`,
  );

  // Verify 5 distinct bills were created
  const { rows } = await query(
    `SELECT COUNT(*) AS cnt FROM bills
     WHERE salon_id = $1 AND bill_date = $2 AND customer_name LIKE 'Concurrent Customer%'`,
    [salonId, today],
  );
  assert.equal(
    Number(rows[0].cnt),
    5,
    'Exactly 5 bills should exist for concurrent customers',
  );
});

// ── 2. Concurrent appointments for same slot ────────────────────────────

test('Concurrency: same appointment slot - concurrent access handled', async () => {
  const today = new Date().toISOString().slice(0, 10);

  // Fire 5 concurrent appointment requests for the same slot
  const promises = [];
  for (let i = 0; i < 5; i++) {
    promises.push(
      request(
        'POST',
        '/api/v1/appointments',
        {
          customerType: 'men',
          date: today,
          startTime: '11:00',
          durationMinutes: 30,
          name: `Concurrent Patient ${i}`,
          phone: `98765432${20 + i}`,
          services: [{ id: serviceId, quantity: 1 }],
        },
        token,
      ),
    );
  }

  const results = await Promise.all(promises);

  // Count successes and conflicts
  const successCount = results.filter((r) => r.status === 201).length;
  const conflictCount = results.filter((r) => r.status === 409).length;

  // At least 1 should succeed, no more than 5
  assert.ok(
    successCount >= 1,
    'At least 1 appointment should succeed for concurrent slot',
  );
  assert.ok(
    successCount <= 5,
    'No more than 5 appointments should succeed for concurrent slot',
  );

  // Verify appointment count matches successes
  const { rows } = await query(
    `SELECT COUNT(*) AS cnt FROM appointments
     WHERE salon_id = $1 AND appointment_date = $2 AND start_time = '11:00'`,
    [salonId, today],
  );
  assert.equal(
    Number(rows[0].cnt),
    successCount,
    'Appointment count should match success count',
  );
});

// ── 3. Transaction rollback - failed bill leaves no partial data ───────

test('Atomicity: failed bill creation leaves no partial bill_items', async () => {
  const billCountBefore = await query('SELECT COUNT(*) AS cnt FROM bills');
  const before = Number(billCountBefore.rows[0].cnt);

  const billItemCountBefore = await query(
    'SELECT COUNT(*) AS cnt FROM bill_items',
  );
  const beforeItems = Number(billItemCountBefore.rows[0].cnt);

  // Try to create a bill with invalid data (excessive discount)
  await request(
    'POST',
    '/api/v1/bills',
    {
      customerType: 'men',
      billDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'cash',
      customerName: 'Failed Bill',
      services: [{ id: serviceId, quantity: 1 }],
      addons: [],
      discount: 999999, // way too much
    },
    token,
  );

  // Verify no new bills were created
  const billCountAfter = await query('SELECT COUNT(*) AS cnt FROM bills');
  assert.equal(
    Number(billCountAfter.rows[0].cnt),
    before,
    'Failed bill creation should not create a bill',
  );

  // Verify no bill_items were partially created
  const billItemCountAfter = await query(
    'SELECT COUNT(*) AS cnt FROM bill_items',
  );
  assert.equal(
    Number(billItemCountAfter.rows[0].cnt),
    beforeItems,
    'Failed bill creation should not create bill items',
  );
});

// ── 4. Duplicate invoice number prevention ──────────────────────────────

test('Integrity: invoice numbers are unique per salon', async () => {
  const today = new Date().toISOString().slice(0, 10);

  // Create two bills
  await request(
    'POST',
    '/api/v1/bills',
    {
      customerType: 'men',
      billDate: today,
      paymentMethod: 'cash',
      customerName: 'Duplicate Test 1',
      services: [{ id: serviceId, quantity: 1 }],
      addons: [],
      discount: 0,
    },
    token,
  );
  await request(
    'POST',
    '/api/v1/bills',
    {
      customerType: 'men',
      billDate: today,
      paymentMethod: 'cash',
      customerName: 'Duplicate Test 2',
      services: [{ id: serviceId, quantity: 1 }],
      addons: [],
      discount: 0,
    },
    token,
  );

  // Verify both bills have unique receipt numbers
  const { rows } = await query(
    `SELECT receipt_number FROM bills
     WHERE salon_id = $1 AND bill_date = $2 AND customer_name LIKE 'Duplicate Test%'`,
    [salonId, today],
  );
  const receiptNumbers = rows.map((r) => r.receipt_number);
  const uniqueReceiptNumbers = new Set(receiptNumbers);
  assert.equal(
    uniqueReceiptNumbers.size,
    receiptNumbers.length,
    'All bills should have unique receipt numbers',
  );
});

// ── 5. No orphan rows - bill_items always have valid bill reference ─────

test('Integrity: no orphan bill_items', async () => {
  // Verify no orphan bill_items (items without a valid bill)
  const orphanResult = await query(
    `SELECT COUNT(*) AS cnt FROM bill_items bi
     LEFT JOIN bills b ON bi.bill_id = b.id
     WHERE b.id IS NULL`,
  );
  const orphanCount = orphanResult.rows?.[0]?.cnt ?? 0;
  assert.equal(
    Number(orphanCount),
    0,
    'No orphan bill_items should exist',
  );

  // Create a bill and verify bill_items are consistent
  const res = await request(
    'POST',
    '/api/v1/bills',
    {
      customerType: 'men',
      billDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'cash',
      customerName: 'Orphan Test',
      services: [{ id: serviceId, quantity: 2 }],
      addons: [],
      discount: 0,
    },
    token,
  );
  assert.equal(res.status, 201);

  // Verify no orphans after bill creation
  const orphanResult2 = await query(
    `SELECT COUNT(*) AS cnt FROM bill_items bi
     LEFT JOIN bills b ON bi.bill_id = b.id
     WHERE b.id IS NULL`,
  );
  const orphanCount2 = orphanResult2.rows?.[0]?.cnt ?? 0;
  assert.equal(
    Number(orphanCount2),
    0,
    'No orphan bill_items should exist after bill creation',
  );
});
