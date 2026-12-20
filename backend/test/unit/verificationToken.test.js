const { test } = require('node:test');
const assert = require('node:assert/strict');

const { signToken, verifyToken } = require('../../utils/token');
const {
  signVerificationToken,
  verifyVerificationToken,
} = require('../../utils/verificationToken');

const user = { id: 9, email: 'owner@example.com', salon_id: 3, role: 'owner' };

test('verification tokens carry the user and OTP purpose', () => {
  const payload = verifyVerificationToken(signVerificationToken(user));
  assert.equal(payload.sub, '9');
  assert.equal(payload.email, 'owner@example.com');
  assert.equal(payload.purpose, 'verify_email');
  assert.equal(payload.aud, 'salondesk-otp');
});

test('verification tokens cannot be used as access tokens', () => {
  const verification = signVerificationToken(user);
  assert.throws(() => verifyToken(verification));
});

test('access tokens cannot be used to verify OTPs', () => {
  const access = signToken(user);
  assert.throws(() => verifyVerificationToken(access));
});

test('tampered verification tokens are rejected', () => {
  const token = signVerificationToken(user);
  const tampered = `${token.slice(0, -1)}${token.at(-1) === 'a' ? 'b' : 'a'}`;
  assert.throws(() => verifyVerificationToken(tampered));
});
