const ApiError = require('../utils/ApiError');
const { verifyToken, hashToken } = require('../utils/token');
const { query } = require('../db/pool');

// Requires `Authorization: Bearer <jwt>`. Verifies the token, rejects tokens
// revoked via logout (denylist), then reloads the user so deleted accounts
// cannot keep using an unexpired token.
async function requireAuth(req, _res, next) {
  try {
    const header = req.get('authorization') || '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) {
      throw new Error('Missing bearer token');
    }

    const rawToken = match[1].trim();
    const payload = verifyToken(rawToken);
    const userId = Number(payload.sub);
    if (!Number.isInteger(userId)) {
      throw new Error('Invalid subject claim');
    }

    // Revoked-by-logout check: one indexed primary-key lookup.
    const { rows: revoked } = await query(
      'SELECT 1 FROM auth_token_denylist WHERE token_hash = $1 AND expires_at > now()',
      [hashToken(rawToken)],
    );
    if (revoked.length) {
      throw new Error('Token revoked');
    }

    // Handlers that need the raw token (logout) read it from here.
    req.authToken = rawToken;

    const { rows } = await query(
      `SELECT u.id, u.salon_id, u.full_name, u.email, u.role,
              u.email_verified_at, s.name AS salon_name,
              s.logo_url AS salon_logo_url,
              s.address AS salon_address, s.city AS salon_city, s.state AS salon_state
         FROM users u
         LEFT JOIN salons s ON s.id = u.salon_id
        WHERE u.id = $1`,
      [userId]
    );
    const user = rows[0];
    if (!user) {
      throw new Error('User no longer exists');
    }

    req.user = user;
    req.tokenPayload = payload;
    next();
  } catch (_err) {
    next(
      new ApiError(401, 'Invalid or expired access token.', {
        code: 'INVALID_TOKEN',
      })
    );
  }
}

module.exports = { requireAuth };
