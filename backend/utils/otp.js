const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const OTP_ROUNDS = 10;

/** Cryptographically random 6-digit code, always zero-padded. */
function generateOtp() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

function hashOtp(code) {
  return bcrypt.hash(code, OTP_ROUNDS);
}

function verifyOtp(code, hash) {
  return bcrypt.compare(code, hash);
}

function isValidOtp(value) {
  return typeof value === 'string' && /^\d{6}$/.test(value);
}

module.exports = { generateOtp, hashOtp, verifyOtp, isValidOtp };
