// Forgot password flow — reset via email OTP.
//
// POST /api/v1/auth/forgot-password   { email }
//   Finds the account by email, issues a single-use 6-digit code, emails it,
//   and always responds 200 (never reveals whether the email exists).
//
// POST /api/v1/auth/reset-password    { email, otp, newPassword }
//   Looks up the account's latest unconsumed, unexpired reset code for that
//   email, verifies it, sets the new password, consumes the code, and logs the
//   user in with a fresh JWT. The emailed code proves access to the inbox, so
//   the email field is only used to locate the code — it grants nothing on its
//   own.

const { pool, query } = require('../db/pool');
const bcrypt = require('bcryptjs');
const config = require('../config');
const ApiError = require('../utils/ApiError');
const {
  generateOtp,
  hashOtp,
  verifyOtp,
  isValidOtp,
} = require('../utils/otp');
const { signToken } = require('../utils/token');
const { sendResetPasswordEmail } = require('../utils/mailer');

const SALT_ROUNDS = 10;

function publicUser(user) {
  return {
    id: String(user.id),
    salonId: String(user.salon_id),
    salonName: user.salon_name,
    fullName: user.full_name,
    email: user.email,
    role: user.role,
    emailVerified: Boolean(user.email_verified_at),
  };
}

function tokenResponse(user) {
  return {
    token: signToken(user),
    tokenType: 'Bearer',
    expiresIn: config.jwt.expiresIn,
    user: publicUser(user),
  };
}

// POST /api/v1/auth/forgot-password
async function forgotPassword(req, res) {
  const { email } = req.body || {};
  const normalized =
    typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!normalized) {
    throw new ApiError(400, 'Email address is required.', {
      code: 'MISSING_EMAIL',
      fieldErrors: { email: 'Email address is required.' },
    });
  }

  const { rows } = await query(
    `SELECT u.id, u.email
       FROM users u
      WHERE lower(u.email) = $1`,
    [normalized]
  );
  const user = rows[0];

  // Never reveal whether the email exists: if there's no account, respond
  // with the same generic message and issue no code.
  if (!user) {
    return res.json({
      message:
        'If an account with that email exists, a reset code has been sent.',
      email: normalized,
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Invalidate any previous unconsumed reset codes for this user.
    await client.query(
      `UPDATE email_otps
         SET consumed_at = now()
       WHERE user_id = $1 AND purpose = 'password_reset'
         AND consumed_at IS NULL`,
      [user.id]
    );

    const otp = generateOtp();
    const otpHash = await hashOtp(otp);
    const expiresAt = new Date(
      Date.now() + config.otp.expiresInMinutes * 60_000
    );

    await client.query(
      `INSERT INTO email_otps
         (user_id, email, otp_hash, expires_at, purpose)
       VALUES ($1, $2, $3, $4, 'password_reset')`,
      [user.id, user.email, otpHash, expiresAt]
    );

    await client.query('COMMIT');

    try {
      await sendResetPasswordEmail({
        to: user.email,
        otp,
        expiresInMinutes: config.otp.expiresInMinutes,
      });
    } catch (_err) {
      // The code is stored; only delivery failed. The user can retry sending.
      throw new ApiError(502, 'Unable to send the reset email.', {
        code: 'MAIL_DELIVERY_FAILED',
      });
    }

    res.json({
      message:
        'If an account with that email exists, a reset code has been sent.',
      email: user.email,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// POST /api/v1/auth/reset-password
async function resetPassword(req, res) {
  const { email, otp, newPassword } = req.body || {};
  const normalized =
    typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!normalized) {
    throw new ApiError(400, 'Email address is required.', {
      code: 'MISSING_EMAIL',
      fieldErrors: { email: 'Email address is required.' },
    });
  }
  if (!isValidOtp(otp)) {
    throw new ApiError(400, 'Enter the 6-digit reset code.', {
      code: 'INVALID_OTP_FORMAT',
      fieldErrors: { otp: 'Enter the 6-digit reset code.' },
    });
  }
  if (
    typeof newPassword !== 'string' ||
    newPassword.length < 8 ||
    newPassword.length > 128
  ) {
    throw new ApiError(400, 'Password must be between 8 and 128 characters.', {
      code: 'INVALID_PASSWORD',
      fieldErrors: {
        newPassword: 'Password must be between 8 and 128 characters.',
      },
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Locate the user, then their latest unconsumed, unexpired reset code.
    const { rows: userRows } = await client.query(
      `SELECT id FROM users WHERE lower(email) = $1`,
      [normalized]
    );
    const user = userRows[0];

    const { rows: codeRows } = await client.query(
      `SELECT * FROM email_otps
        WHERE user_id = $1 AND purpose = 'password_reset'
          AND consumed_at IS NULL AND expires_at > now()
        ORDER BY created_at DESC LIMIT 1`,
      [user ? user.id : 0]
    );
    const codeRow = codeRows[0];

    if (!user || !codeRow) {
      throw new ApiError(400, 'No valid reset code found. Request a new one.', {
        code: 'NO_RESET_CODE',
        fieldErrors: { otp: 'No valid reset code found. Request a new one.' },
      });
    }

    if (codeRow.attempts >= config.otp.maxAttempts) {
      throw new ApiError(429, 'Too many attempts. Request a new code.', {
        code: 'OTP_ATTEMPTS_EXCEEDED',
      });
    }

    if (!(await verifyOtp(otp, codeRow.otp_hash))) {
      await client.query(
        'UPDATE email_otps SET attempts = attempts + 1 WHERE id = $1',
        [codeRow.id]
      );
      throw new ApiError(400, 'Incorrect reset code.', {
        code: 'OTP_MISMATCH',
        fieldErrors: { otp: 'Incorrect reset code.' },
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

    await client.query(
      'UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2',
      [passwordHash, user.id]
    );

    // Consume this code and invalidate any other reset codes for the user.
    await client.query(
      `UPDATE email_otps
         SET consumed_at = now()
       WHERE user_id = $1 AND purpose = 'password_reset' AND consumed_at IS NULL`,
      [user.id]
    );

    await client.query('COMMIT');

    const { rows } = await client.query(
      `SELECT u.id, u.salon_id, u.full_name, u.email, u.role,
              u.email_verified_at, s.name AS salon_name
         FROM users u
         JOIN salons s ON s.id = u.salon_id
        WHERE u.id = $1`,
      [user.id]
    );
    res.json(tokenResponse(rows[0]));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { forgotPassword, resetPassword };