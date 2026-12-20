const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const config = require('../../config');
const { signToken, verifyToken } = require('../../utils/token');

const user = { id: 42, salon_id: 7, role: 'owner' };

test('signed tokens carry tenant claims and can be verified', () => {
  const token = signToken(user);
  const payload = verifyToken(token);

  assert.equal(payload.sub, '42');
  assert.equal(payload.salonId, '7');
  assert.equal(payload.role, 'owner');
  assert.equal(payload.iss, config.jwt.issuer);
  assert.equal(payload.aud, config.jwt.audience);
  assert.ok(payload.exp > payload.iat);
});

test('tampered tokens are rejected', () => {
  const token = signToken(user);
  const tampered = `${token.slice(0, -1)}${token.at(-1) === 'a' ? 'b' : 'a'}`;
  assert.throws(() => verifyToken(tampered));
});

test('tokens with a different issuer or audience are rejected', () => {
  const wrongAudience = jwt.sign(
    { sub: '42', salonId: '7', role: 'owner' },
    config.jwt.secret,
    { audience: 'other-app', issuer: config.jwt.issuer },
  );
  assert.throws(() => verifyToken(wrongAudience));

  const wrongIssuer = jwt.sign(
    { sub: '42', salonId: '7', role: 'owner' },
    config.jwt.secret,
    { audience: config.jwt.audience, issuer: 'other-api' },
  );
  assert.throws(() => verifyToken(wrongIssuer));
});

test('expired tokens are rejected', () => {
  const expired = jwt.sign(
    { sub: '42', salonId: '7', role: 'owner' },
    config.jwt.secret,
    {
      audience: config.jwt.audience,
      issuer: config.jwt.issuer,
      expiresIn: -10,
    },
  );
  assert.throws(() => verifyToken(expired), /expired/i);
});
