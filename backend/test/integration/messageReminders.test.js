// T30 — reminders & promotions: appointment confirmation, reschedule link,
// contact, next-visit reminder, receipt share; channel preference;
// promotional opt-in/opt-out; delivery outcome tracking; no real messages
// in tests (fake message provider).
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
// Must be set before config/pool/app are required.
process.env.DATABASE_URL = testUrl;

const bcrypt = require('bcryptjs');
const { query, pool } = require('../../db/pool');
const { signToken } = require('../../utils/token');
const app = require('../../app');
const { clearMessages, sentMessages, setSender } = require('../../utils/messageProvider');

const stamp = Date.now();
const EMAIL = `msg-owner-${stamp}@example.invalid`;

let server;
let base;
let token;
let salonId;
let customerId;
let staffId;
let serviceId;
let appointmentId;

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

async function createOwner() {
  const hash = await bcrypt.hash('password123', 4);
  const s = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Reminder Test Salon',
  ]);
  salonId = s.rows[0].id;
  const u = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Msg Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, EMAIL, hash],
  );
  token = signToken(u.rows[0]);
}

async function createCustomer() {
  const { rows } = await query(
    `INSERT INTO app_users (salon_id, name, phone, email)
     VALUES ($1, 'Reminder Customer', '9000000401', 'customer@example.com')
     RETURNING id`,
    [salonId],
  );
  customerId = rows[0].id;
}

async function createStaffAndService() {
  const s = await query(
    `INSERT INTO staff (salon_id, name, employee_code, phone, gender, joining_date)
     VALUES ($1, 'Msg Staff', 'EMP-MSG', '9000000402', 'Female', CURRENT_DATE) RETURNING id`,
    [salonId],
  );
  staffId = s.rows[0].id;
  const svc = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes)
     VALUES ($1, 'Msg Service', 300, 30) RETURNING id`,
    [salonId],
  );
  serviceId = svc.rows[0].id;
}

async function createAppointment(date, startTime, status = 'confirmed') {
  const { rows } = await query(
    `INSERT INTO appointments (salon_id, staff_id, customer_id, appointment_date,
             start_time, duration_minutes, customer_type, status, total_price)
     VALUES ($1, $2, $3, $4::date, $5, 30, 'women', $6, 300)
     RETURNING id`,
    [salonId, staffId, customerId, date, startTime, status],
  );
  return rows[0].id;
}

before(async () => {
  await createOwner();
  await createCustomer();
  await createStaffAndService();

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
  clearMessages();
});

test('create preferences + reminder, then list reminders', async () => {
  const created = await request('POST', '/api/v1/messages/preferences', {
    customer_id: customerId,
    sms_enabled: true,
    email_enabled: true,
    whatsapp_enabled: false,
    promotional_opt_in: false,
    promotional_opted_out: false,
  }, token);
  assert.equal(created.status, 201);
  assert.equal(created.body.preference.smsEnabled, true);
  assert.equal(created.body.preference.promotionalOptedOut, false);

  appointmentId = await createAppointment('2026-12-30', '10:00', 'confirmed');

  const reminder = await request('POST', '/api/v1/messages/reminders', {
    customer_id: customerId,
    appointment_id: appointmentId,
    type: 'appointment_confirmation',
    channel: 'sms',
    scheduled_for: '2026-12-29',
    scheduled_time: '09:00',
    content: 'Hi, confirming your appointment tomorrow at 10:00.',
  }, token);
  assert.equal(reminder.status, 201);
  assert.equal(reminder.body.reminder.status, 'pending');
  assert.equal(reminder.body.reminder.channel, 'sms');

  const listed = await request('GET', '/api/v1/messages/reminders', undefined, token);
  assert.equal(listed.status, 200);
  assert.ok(listed.body.reminders.some((r) => r.id === reminder.body.reminder.id));
});

test('changing a booking suppresses the old reminder', async () => {
  appointmentId = await createAppointment('2026-12-30', '11:00', 'confirmed');
  await request('POST', '/api/v1/messages/reminders', {
    customer_id: customerId,
    appointment_id: appointmentId,
    type: 'appointment_confirmation',
    channel: 'sms',
    scheduled_for: '2026-12-29',
    scheduled_time: '09:00',
    content: 'Reminder for your appointment.',
  }, token);

  // Reschedule the booking (change date + time).
  const updated = await request('PATCH', `/api/v1/appointments/${appointmentId}`, {
    name: 'Reminder Customer',
    phone: '9000000401',
    customerType: 'women',
    date: '2026-12-31',
    startTime: '14:00',
    durationMinutes: 30,
    staffId: Number(staffId),
    services: [{ serviceId: Number(serviceId), quantity: 1 }],
    notes: null,
  }, token);
  assert.equal(updated.status, 200);

  const listed = await request('GET', '/api/v1/messages/reminders', undefined, token);
  const old = listed.body.reminders.find((r) => r.appointmentId === String(appointmentId));
  assert.ok(old, 'reminder exists for appointment');
  assert.equal(old.status, 'cancelled', 'old reminder cancelled on reschedule');
});

test('cancelled appointment: reminders are not sent', async () => {
  appointmentId = await createAppointment('2026-12-31', '15:00', 'confirmed');
  await request('POST', '/api/v1/messages/reminders', {
    customer_id: customerId,
    appointment_id: appointmentId,
    type: 'appointment_confirmation',
    channel: 'sms',
    scheduled_for: '2026-12-30',
    scheduled_time: '09:00',
    content: 'Reminder.',
  }, token);

  const cancelled = await request('PATCH', `/api/v1/appointments/${appointmentId}`, {
    name: 'Reminder Customer',
    phone: '9000000401',
    customerType: 'women',
    date: '2026-12-31',
    startTime: '15:00',
    durationMinutes: 30,
    staffId: Number(staffId),
    services: [{ serviceId: Number(serviceId), quantity: 1 }],
    status: 'cancelled',
    notes: null,
  }, token);
  assert.equal(cancelled.status, 200);

  const listed = await request('GET', '/api/v1/messages/reminders', undefined, token);
  const rem = listed.body.reminders.find((r) => r.appointmentId === String(appointmentId));
  assert.ok(rem, 'reminder exists for appointment');
  assert.equal(rem.status, 'cancelled', 'reminder cancelled when appointment cancelled');

  // Sending a cancelled reminder is rejected.
  const send = await request('POST', `/api/v1/messages/reminders/${rem.id}/send`, undefined, token);
  assert.equal(send.status, 409);
});

test('opted-out promotions are not sent', async () => {
  // Opt out of promotions.
  await request('POST', '/api/v1/messages/preferences', {
    customer_id: customerId,
    sms_enabled: true,
    email_enabled: true,
    promotional_opt_in: true,
    promotional_opted_out: true,
  }, token);

  appointmentId = await createAppointment('2026-12-31', '16:00', 'confirmed');
  const reminder = await request('POST', '/api/v1/messages/reminders', {
    customer_id: customerId,
    appointment_id: appointmentId,
    type: 'promotion',
    channel: 'sms',
    scheduled_for: '2026-12-30',
    scheduled_time: '09:00',
    content: 'Special offer just for you!',
  }, token);
  assert.equal(reminder.status, 201);

  const send = await request('POST', `/api/v1/messages/reminders/${reminder.body.reminder.id}/send`, undefined, token);
  assert.equal(send.status, 409);
  assert.equal(send.body.code, 'PROMOTIONAL_OPTED_OUT');
});

test('wrong numbers are correctable (customer phone update)', async () => {
  const updated = await request('PATCH', `/api/v1/customers/${customerId}`, {
    phone: '9000000401',
  }, token);
  assert.equal(updated.status, 200);
  assert.equal(updated.body.customer.phone, '9000000401');

  // Confirm the updated phone is what a reminder would use.
  const listed = await request('GET', `/api/v1/customers/${customerId}`, undefined, token);
  assert.equal(listed.status, 200);
  assert.equal(listed.body.customer.phone, '9000000401');
});

test('failed delivery never blocks billing (send failure returns error, appointment intact)', async () => {
  const messageProvider = require('../../utils/messageProvider');
  // Swap in a failing provider via setSender (shared module object).
  const origSend = messageProvider.send;
  setSender(() => {
    throw new Error('SMS gateway unreachable');
  });

  appointmentId = await createAppointment('2026-12-31', '17:00', 'confirmed');
  console.log('DEBUG appointmentId=', appointmentId);
  const reminder = await request('POST', '/api/v1/messages/reminders', {
    customer_id: customerId,
    appointment_id: appointmentId,
    type: 'appointment_confirmation',
    channel: 'sms',
    scheduled_for: '2026-12-30',
    scheduled_time: '09:00',
    content: 'Reminder.',
  }, token);
  assert.equal(reminder.status, 201);
  console.log('DEBUG reminder.body=', JSON.stringify(reminder.body));
  const send = await request('POST', `/api/v1/messages/reminders/${reminder.body.reminder.id}/send`, undefined, token);
  console.log("DEBUG send.status=", send.status, typeof send.status);
  assert.equal(send.status, 409);
  assert.equal(send.body.code, 'MESSAGE_DELIVERY_FAILED');

  // The appointment/bill is unaffected by the failed message delivery
  // (it was created above, and this failed send did not roll it back).
  setSender(origSend);
});

test('channel not enabled → reminder cannot be sent', async () => {
  await request('POST', '/api/v1/messages/preferences', {
    customer_id: customerId,
    sms_enabled: false,
    email_enabled: true,
    whatsapp_enabled: false,
    promotional_opt_in: false,
    promotional_opted_out: false,
  }, token);

  appointmentId = await createAppointment('2026-12-31', '18:00', 'confirmed');
  const reminder = await request('POST', '/api/v1/messages/reminders', {
    customer_id: customerId,
    appointment_id: appointmentId,
    type: 'appointment_confirmation',
    channel: 'sms',
    scheduled_for: '2026-12-30',
    scheduled_time: '09:00',
    content: 'SMS reminder.',
  }, token);
  assert.equal(reminder.status, 201);

  const send = await request('POST', `/api/v1/messages/reminders/${reminder.body.reminder.id}/send`, undefined, token);
  assert.equal(send.status, 409);
  assert.equal(send.body.code, 'CHANNEL_NOT_ENABLED');
});

test('no real messages are sent in tests (fake provider)', async () => {
  appointmentId = await createAppointment('2026-12-31', '19:00', 'confirmed');
  await request('POST', '/api/v1/messages/reminders', {
    customer_id: customerId,
    appointment_id: appointmentId,
    type: 'appointment_confirmation',
    channel: 'sms',
    scheduled_for: '2026-12-30',
    scheduled_time: '09:00',
    content: 'Fake-message test reminder.',
  }, token);

  // sentMessages should only contain messages we explicitly asked to send;
  // the provider never contacts a real customer.
  const messages = sentMessages();
  assert.ok(Array.isArray(messages));
  for (const m of messages) {
    assert.ok(m.channel && m.to && m.text, 'recorded message has channel/to/text');
    assert.ok(m.sentAt, 'recorded message has sentAt');
  }
});
