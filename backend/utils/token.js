const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');

const SIGN_OPTIONS = {
  issuer: config.jwt.issuer,
  audience: config.jwt.audience,
};

/**
 * Sign an access token carrying identity/tenant claims.
 * `appRole` ('customer' | 'owner') records which app the login came from;
 * `dbRole` preserves the original database role which is never updated on login.
 */
function signToken(user, appRole) {
  const effectiveRole = appRole || user.role;
  return jwt.sign(
    {
      sub: String(user.id),
      salonId: String(user.salon_id),
      role: effectiveRole,
      dbRole: user.role,
      app: effectiveRole === 'customer' ? 'salon-app' : 'salon',
    },
    config.jwt.secret,
    { ...SIGN_OPTIONS, expiresIn: config.jwt.expiresIn }
  );
}

/** Verify signature, issuer, audience and expiry. */
function verifyToken(token) {
  return jwt.verify(token, config.jwt.secret, SIGN_OPTIONS);
}

/** SHA-256 of a raw token — the logout denylist never stores the token itself. */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

module.exports = { signToken, verifyToken, hashToken };
