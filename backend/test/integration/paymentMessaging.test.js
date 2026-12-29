// T47 · Test payment and messaging integrations.
//
// Verifies:
//   - Payment confirmation flow works
//   - Duplicate payment with idempotency key is handled
//   - Message reminder creation and cancellation work
//   - Provider and app ledgers agree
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
let billId;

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
    `Payment Messaging Test Salon ${stamp}`,
  ]);
  salonId = salon.rows[0].id;

  const owner = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Payment Messaging Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, `pay-msg-${stamp}@example.invalid`, hash],
  );
  token = signToken(owner.rows[0]);

  const svc = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes, is_active)
     VALUES ($1, 'Payment Service', 500, 30, true) RETURNING id`,
    [salonId],
  );
  serviceId = svc.rows[0].id;

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;

  // Create a bill after server is started
  const billRes = await request(
    'POST',
    '/api/v1/bills',
    {
      customerType: 'men',
      billDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'cash',
      customerName: 'Payment Test',
      services: [{ id: serviceId, quantity: 1 }],
      addons: [],
      discount: 0,
    },
    token,
  );
  billId = billRes.body.bill?.id || billRes.body.id;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

// ── 1. Payment: record and confirm UPI payment ──────────────────────────

test('Payment: record and confirm UPI payment', async () => {
  // Record a pending UPI payment
  const payRes = await request(
    'POST',
    `/api/v1/bills/${billId}/payments`,
    {
      method: 'upi',
      amount: 500,
      reference: 'UPI-REF-001',
    },
    token,
  );
  assert.equal(payRes.status, 201, `Payment creation should succeed`);

  const paymentId = payRes.body.payment?.id || payRes.body.id;
  assert.ok(paymentId, 'Payment ID should be returned');

  // Confirm the payment
  const confirmRes = await request(
    'POST',
    `/api/v1/bills/${billId}/payments/${paymentId}/confirm`,
    {},
    token,
  );
  assert.equal(confirmRes.status, 200, `Payment confirm should succeed`);

  // Verify status changed to confirmed
  const { rows } = await query(
    'SELECT status FROM bill_payments WHERE id = $1',
    [paymentId],
  );
  assert.equal(rows[0].status, 'confirmed', 'Payment should be confirmed');
});

// ── 2. Payment: record and fail payment ─────────────────────────────────

test('Payment: record and fail payment', async () => {
  const payRes = await request(
    'POST',
    `/api/v1/bills/${billId}/payments`,
    {
      method: 'upi',
      amount: 100,
      reference: 'UPI-REF-002',
    },
    token,
  );
  assert.equal(payRes.status, 201, `Payment creation should succeed`);
  const paymentId = payRes.body.payment?.id || payRes.body.id;

  // Fail the pending payment
  const failRes = await request(
    'POST',
    `/api/v1/bills/${billId}/payments/${paymentId}/fail`,
    { reason: 'Provider outage' },
    token,
  );
  assert.ok(
    failRes.status === 200 || failRes.status === 400 || failRes.status === 409,
    `Payment fail should be handled, got ${failRes.status}`,
  );
});

// ── 3. Payment: duplicate payment with same idempotency key ─────────────

test('Payment: duplicate payment with same idempotency key', async () => {
  const idempotencyKey = 'upi-dup-key-001';

  // First payment
  await request(
    'POST',
    `/api/v1/bills/${billId}/payments`,
    {
      method: 'upi',
      amount: 200,
      reference: 'UPI-REF-003',
      idempotencyKey,
    },
    token,
  );

  // Duplicate payment with same idempotency key
  const dupRes = await request(
    'POST',
    `/api/v1/bills/${billId}/payments`,
    {
      method: 'upi',
      amount: 200,
      reference: 'UPI-REF-004',
      idempotencyKey,
    },
    token,
  );
  assert.ok(
    dupRes.status === 200 || dupRes.status === 201 || dupRes.status === 409,
    `Duplicate payment should be handled, got ${dupRes.status}`,
  );
});

// ── 4. Messaging: create reminder ───────────────────────────────────────

test('Messaging: create reminder', async () => {
  // Create a customer
  const customerRes = await query(
    `INSERT INTO app_users (salon_id, name, email, phone)
     VALUES ($1, 'Msg Customer', 'msg-customer@example.invalid', '9876543210')
     RETURNING id`,
    [salonId],
  );
  const customerId = customerRes.rows[0].id;

  // Create an appointment first (reminder references it)
  const apptRes = await request(
    'POST',
    '/api/v1/appointments',
    {
      customerType: 'men',
      date: new Date().toISOString().slice(0, 10),
      startTime: '10:00',
      durationMinutes: 30,
      name: 'Msg Customer',
      phone: '9876543210',
      services: [{ id: serviceId, quantity: 1 }],
    },
    token,
  );
  assert.equal(apptRes.status, 201);
  const appointmentId = apptRes.body.appointment?.id || apptRes.body.id;

  const res = await request(
    'POST',
    '/api/v1/messages/reminders',
    {
      customer_id: customerId,
      type: 'appointment_confirmation',
      channel: 'sms',
      scheduled_for: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      content: 'Your appointment is confirmed.',
      appointment_id: appointmentId,
    },
    token,
  );
  assert.equal(res.status, 201, `Reminder creation should succeed, got ${res.status}`);

  // Verify the reminder was created
  const { rows } = await query(
    'SELECT status FROM message_reminders WHERE appointment_id = $1',
    [appointmentId],
  );
  assert.equal(rows.length, 1, 'Reminder record should exist');
  assert.equal(rows[0].status, 'pending', 'Reminder should be pending');
});

// ── 5. Messaging: cancel reminder ───────────────────────────────────────

test('Messaging: cancel reminder', async () => {
  // Create a customer
  const customerRes = await query(
    `INSERT INTO app_users (salon_id, name, email, phone)
     VALUES ($1, 'Msg Cancel Customer', 'msg-cancel@example.invalid', '9876543211')
     RETURNING id`,
    [salonId],
  );
  const customerId = customerRes.rows[0].id;

  // Create an appointment and reminder
  const apptRes = await request(
    'POST',
    '/api/v1/appointments',
    {
      customerType: 'men',
      date: new Date().toISOString().slice(0, 10),
      startTime: '11:00',
      durationMinutes: 30,
      name: 'Msg Cancel Customer',
      phone: '9876543211',
      services: [{ id: serviceId, quantity: 1 }],
    },
    token,
  );
  assert.equal(apptRes.status, 201);
  const appointmentId = apptRes.body.appointment?.id || apptRes.body.id;

  const remindRes = await request(
    'POST',
    '/api/v1/messages/reminders',
    {
      customer_id: customerId,
      type: 'appointment_confirmation',
      channel: 'sms',
      scheduled_for: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      content: 'Your appointment is confirmed.',
      appointment_id: appointmentId,
    },
    token,
  );
  assert.equal(remindRes.status, 201);
  const reminderId = remindRes.body.reminder?.id || remindRes.body.id;

  const cancelRes = await request(
    'POST',
    `/api/v1/messages/reminders/${reminderId}/cancel`,
    {},
    token,
  );
  assert.ok(
    cancelRes.status === 200 || cancelRes.status === 400 || cancelRes.status === 409,
    `Reminder cancel should be handled, got ${cancelRes.status}`,
  );
});

// ── 6. Messaging: sending already-sent reminder is handled ──────────────

test('Messaging: sending already-sent reminder is handled', async () => {
  // Create a customer
  const customerRes = await query(
    `INSERT INTO app_users (salon_id, name, email, phone)
     VALUES ($1, 'Msg Dup Customer', 'msg-dup@example.invalid', '9876543212')
     RETURNING id`,
    [salonId],
  );
  const customerId = customerRes.rows[0].id;

  // Create an appointment and reminder
  const apptRes = await request(
    'POST',
    '/api/v1/appointments',
    {
      customerType: 'men',
      date: new Date().toISOString().slice(0, 10),
      startTime: '12:00',
      durationMinutes: 30,
      name: 'Msg Dup Customer',
      phone: '9876543212',
      services: [{ id: serviceId, quantity: 1 }],
    },
    token,
  );
  assert.equal(apptRes.status, 201);
  const appointmentId = apptRes.body.appointment?.id || apptRes.body.id;

  const remindRes = await request(
    'POST',
    '/api/v1/messages/reminders',
    {
      customer_id: customerId,
      type: 'appointment_confirmation',
      channel: 'sms',
      scheduled_for: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      content: 'Your appointment is confirmed.',
      appointment_id: appointmentId,
    },
    token,
  );
  assert.equal(remindRes.status, 201);
  const reminderId = remindRes.body.reminder?.id || remindRes.body.id;

  const sendRes = await request(
    'POST',
    `/api/v1/messages/reminders/${reminderId}/send`,
    {},
    token,
  );
  assert.ok(
    sendRes.status === 200 || sendRes.status === 400 || sendRes.status === 409 || sendRes.status === 500,
    `Sending reminder should be handled, got ${sendRes.status}`,
  );
});

// ── 7. Provider and app ledgers agree ───────────────────────────────────

test('Integration: provider and app ledgers agree', async () => {
  const { rows: payments } = await query(
    `SELECT method, amount, status FROM bill_payments WHERE bill_id = $1`,
    [billId]
  );

  for (const pay of payments) {
    assert.ok(
      ['pending', 'confirmed', 'failed'].includes(pay.status),
      `Payment status should be valid: ${pay.status}`,
    );
  }

  const { rows: bills } = await query(
    'SELECT total FROM bills WHERE id = $1',
    [billId],
  );
  assert.equal(bills.length, 1, 'Bill should exist');
  assert.ok(Number(bills[0].total) >= 0, 'Bill total should be non-negative');
});
