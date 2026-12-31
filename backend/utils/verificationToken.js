const jwt = require('jsonwebtoken');
const config = require('../config');

// A separate audience ensures an OTP token can never be used as an access token.
const OPTIONS = {
  issuer: config.jwt.issuer,
  audience: 'salondesk-otp',
};

function signVerificationToken(user, options = {}) {
  return jwt.sign(
    {
      sub: String(user.id),
      email: user.email,
      purpose: 'verify_email',
      ...(options.pending ? { pending: true } : {}),
      ...(options.app ? { app: options.app } : {}),
    },
    config.jwt.secret,
    {
      ...OPTIONS,
      expiresIn: `${config.otp.expiresInMinutes}m`,
    }
  );
}

function verifyVerificationToken(token) {
  const payload = jwt.verify(token, config.jwt.secret, OPTIONS);
  if (payload.purpose !== 'verify_email') {
    throw new Error('Wrong token purpose');
  }
  return payload;
}

module.exports = { signVerificationToken, verifyVerificationToken };
