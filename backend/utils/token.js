const jwt = require('jsonwebtoken');
const config = require('../config');

const SIGN_OPTIONS = {
  issuer: config.jwt.issuer,
  audience: config.jwt.audience,
};

/** Sign an access token carrying only identity/tenant claims. */
function signToken(user) {
  return jwt.sign(
    {
      sub: String(user.id),
      salonId: String(user.salon_id),
      role: user.role,
    },
    config.jwt.secret,
    { ...SIGN_OPTIONS, expiresIn: config.jwt.expiresIn }
  );
}

/** Verify signature, issuer, audience and expiry. */
function verifyToken(token) {
  return jwt.verify(token, config.jwt.secret, SIGN_OPTIONS);
}

module.exports = { signToken, verifyToken };
