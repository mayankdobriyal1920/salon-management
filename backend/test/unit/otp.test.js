const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  generateOtp,
  hashOtp,
  verifyOtp,
  isValidOtp,
} = require('../../utils/otp');

test('generateOtp returns random 6-digit strings', () => {
  const codes = new Set(Array.from({ length: 100 }, () => generateOtp()));
  assert.equal(codes.size, 100);
  for (const code of codes) assert.match(code, /^\d{6}$/);
});

test('otp hashes are verified without storing the plaintext code', async () => {
  const code = generateOtp();
  const hash = await hashOtp(code);

  assert.notEqual(hash, code);
  assert.equal(await verifyOtp(code, hash), true);
  assert.equal(
    await verifyOtp(code === '000000' ? '111111' : '000000', hash),
    false,
  );
});

test('isValidOtp only accepts exactly 6 digits', () => {
  assert.equal(isValidOtp('123456'), true);
  assert.equal(isValidOtp('12345'), false);
  assert.equal(isValidOtp('1234567'), false);
  assert.equal(isValidOtp('abcdef'), false);
  assert.equal(isValidOtp(123456), false);
});
