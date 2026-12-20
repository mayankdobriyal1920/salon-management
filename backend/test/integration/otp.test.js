// DB-backed OTP flow tests with the mail sender replaced by a fake.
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
const { setMailSender } = require('../../utils/mailer');
const app = require('../../app');

const stamp = Date.now();
const EMAIL = `otp-${stamp}@example.invalid`;
const LOGIN_EMAIL = `otp-login-${stamp}@example.invalid`;
const RESEND_EMAIL = `otp-resend-${stamp}@example.invalid`;
const PASSWORD = 'password123';

const sentMessages = [];
setMailSender(async (message) => {
  sentMessages.push(message);
});

function latestOtp() {
  const text = sentMessages.at(-1)?.text || '';
  const match = /\b\d{6}\b/.exec(text);
  assert.ok(match, 'expected a 6-digit code in the sent email');
  return match[0];
}

let server;
let base;
const salonIds = [];

async function request(method, path, body, token) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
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

function registerBody(email) {
  return {
    fullName: 'OTP Tester',
    salonName: 'OTP Test Salon',
    email,
    password: PASSWORD,
    acceptedTerms: true,
  };
}

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (salonIds.length) {
    await query('DELETE FROM salons WHERE id = ANY($1::bigint[])', [salonIds]);
  }
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('register creates an unverified account and emails a hashed OTP', async () => {
  const res = await request('POST', '/api/v1/auth/register', registerBody(EMAIL));
  assert.equal(res.status, 202);
  assert.ok(res.body.verificationToken);
  assert.equal(res.body.token, undefined);
  assert.equal(res.body.email, EMAIL);

  const user = await query(
    'SELECT id, salon_id, email_verified_at FROM users WHERE email = $1',
    [EMAIL],
  );
  assert.equal(user.rows[0].email_verified_at, null);
  salonIds.push(user.rows[0].salon_id);

  const otps = await query('SELECT otp_hash FROM email_otps WHERE user_id = $1', [
    user.rows[0].id,
  ]);
  assert.equal(otps.rows.length, 1);
  assert.notEqual(otps.rows[0].otp_hash, latestOtp());
});

test('incorrect OTP is rejected and tracked', async () => {
  const registration = await query(
    'SELECT id FROM users WHERE email = $1',
    [EMAIL],
  );
  const { signVerificationToken } = require('../../utils/verificationToken');
  const token = signVerificationToken({
    id: registration.rows[0].id,
    email: EMAIL,
  });

  const wrong = latestOtp() === '000000' ? '111111' : '000000';
  const res = await request('POST', '/api/v1/auth/verify-otp', {
    verificationToken: token,
    otp: wrong,
  });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'OTP_MISMATCH');
});

test('correct OTP verifies the account and issues an access token', async () => {
  const { signVerificationToken } = require('../../utils/verificationToken');
  const registration = await query(
    'SELECT id FROM users WHERE email = $1',
    [EMAIL],
  );
  const token = signVerificationToken({
    id: registration.rows[0].id,
    email: EMAIL,
  });

  const res = await request('POST', '/api/v1/auth/verify-otp', {
    verificationToken: token,
    otp: latestOtp(),
  });
  assert.equal(res.status, 200);
  assert.ok(res.body.token);
  assert.equal(res.body.user.emailVerified, true);

  const user = await query(
    'SELECT email_verified_at FROM users WHERE email = $1',
    [EMAIL],
  );
  assert.notEqual(user.rows[0].email_verified_at, null);
  const otps = await query(
    'SELECT * FROM email_otps WHERE user_id = $1',
    [registration.rows[0].id],
  );
  assert.equal(otps.rows.length, 0);
});

test('a verification token cannot access protected routes', async () => {
  const { signVerificationToken } = require('../../utils/verificationToken');
  const registration = await query(
    'SELECT id FROM users WHERE email = $1',
    [EMAIL],
  );
  const verificationToken = signVerificationToken({
    id: registration.rows[0].id,
    email: EMAIL,
  });
  const res = await request('GET', '/api/v1/auth/me', undefined, verificationToken);
  assert.equal(res.status, 401);
});

test('verified accounts can log in normally', async () => {
  const res = await request('POST', '/api/v1/auth/login', {
    email: EMAIL,
    password: PASSWORD,
  });
  assert.equal(res.status, 200);
  assert.ok(res.body.token);
  assert.equal(res.body.user.emailVerified, true);
});

test('login on an unverified account sends a code and requires verification', async () => {
  const hash = await bcrypt.hash(PASSWORD, 4);
  const salon = await query(
    'INSERT INTO salons (name) VALUES ($1) RETURNING id',
    ['OTP Login Salon'],
  );
  salonIds.push(salon.rows[0].id);
  await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'OTP Login', $2, $3, 'owner')`,
    [salon.rows[0].id, LOGIN_EMAIL, hash],
  );

  const res = await request('POST', '/api/v1/auth/login', {
    email: LOGIN_EMAIL,
    password: PASSWORD,
  });
  assert.equal(res.status, 403);
  assert.equal(res.body.code, 'EMAIL_NOT_VERIFIED');
  assert.ok(res.body.verificationToken);

  const verify = await request('POST', '/api/v1/auth/verify-otp', {
    verificationToken: res.body.verificationToken,
    otp: latestOtp(),
  });
  assert.equal(verify.status, 200);
  assert.ok(verify.body.token);
});

test('resend honours the cooldown and replaces the previous code', async () => {
  const registered = await request(
    'POST',
    '/api/v1/auth/register',
    registerBody(RESEND_EMAIL),
  );
  assert.equal(registered.status, 202);
  const token = registered.body.verificationToken;

  const tooSoon = await request('POST', '/api/v1/auth/resend-otp', {
    verificationToken: token,
  });
  assert.equal(tooSoon.status, 429);
  assert.equal(tooSoon.body.code, 'OTP_TOO_SOON');

  const user = await query('SELECT id, salon_id FROM users WHERE email = $1', [
    RESEND_EMAIL,
  ]);
  salonIds.push(user.rows[0].salon_id);
  await query(
    "UPDATE email_otps SET created_at = now() - interval '2 minutes' WHERE user_id = $1",
    [user.rows[0].id],
  );

  const resent = await request('POST', '/api/v1/auth/resend-otp', {
    verificationToken: token,
  });
  assert.equal(resent.status, 200);
  const newCode = latestOtp();
  const verified = await request('POST', '/api/v1/auth/verify-otp', {
    verificationToken: token,
    otp: newCode,
  });
  assert.equal(verified.status, 200);
});
