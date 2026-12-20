const ApiError = require('../utils/ApiError');
const { verifyToken } = require('../utils/token');
const { query } = require('../db/pool');

// Requires `Authorization: Bearer <jwt>`. Verifies the token, then reloads the
// user so deleted accounts cannot keep using an unexpired token.
async function requireAuth(req, _res, next) {
  try {
    const header = req.get('authorization') || '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) {
      throw new Error('Missing bearer token');
    }

    const payload = verifyToken(match[1].trim());
    const userId = Number(payload.sub);
    if (!Number.isInteger(userId)) {
      throw new Error('Invalid subject claim');
    }

    const { rows } = await query(
      `SELECT u.id, u.salon_id, u.full_name, u.email, u.role,
              u.email_verified_at, s.name AS salon_name
         FROM users u
         JOIN salons s ON s.id = u.salon_id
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
