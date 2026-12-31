const bcrypt = require('bcryptjs');
const config = require('../config');
const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const { signToken, hashToken } = require('../utils/token');
const { validateRegister, validateLogin } = require('../utils/validation');
const { generateOtp, hashOtp, verifyOtp, isValidOtp } = require('../utils/otp');
const {
  signVerificationToken,
  verifyVerificationToken,
} = require('../utils/verificationToken');
const { sendOtpEmail } = require('../utils/mailer');

const SALT_ROUNDS = 12;
// Compare against a real hash even when the email is unknown, to avoid a
// timing oracle that reveals which accounts exist.
const DUMMY_HASH = bcrypt.hashSync('salondesk-dummy-password', SALT_ROUNDS);

function publicUser(user) {
  const address = user.salon_address || '';
  const parts = [address];
  if (user.salon_city && !address.toLowerCase().includes(user.salon_city.toLowerCase())) {
    parts.push(user.salon_city);
  }
  if (user.salon_state && !parts.join(', ').toLowerCase().includes(user.salon_state.toLowerCase())) {
    parts.push(user.salon_state);
  }
  const salonAddress = parts.filter(Boolean).join(', ');
  return {
    id: String(user.id),
    salonId: user.salon_id != null ? String(user.salon_id) : undefined,
    salonName: user.salon_name,
    salonLogoUrl: user.salon_logo_url || user.logo_url || undefined,
    salonAddress: salonAddress || undefined,
    fullName: user.full_name,
    email: user.email,
    role: user.role,
    emailVerified: Boolean(user.email_verified_at),
  };
}

function tokenResponse(user, appRole) {
  return {
    token: signToken(user, appRole),
    tokenType: 'Bearer',
    expiresIn: config.jwt.expiresIn,
    // publicUser always reports the original DB role (never changed on login).
    user: publicUser(user),
  };
}

/** Resolve the app context role from the request or verification token. */
function requestAppRole(req, payload) {
  const bodyRole =
    typeof req?.body?.role === 'string' ? req.body.role.trim().toLowerCase() : '';
  if (bodyRole === 'customer' || bodyRole === 'owner') return bodyRole;
  if (payload?.app === 'customer' || payload?.appRole === 'customer') return 'customer';
  if (payload?.app === 'owner' || payload?.appRole === 'owner') return 'owner';
  return undefined;
}

function verificationResponse(user, options = {}) {
  return {
    verificationToken: signVerificationToken(user, options),
    email: user.email,
    expiresIn: config.otp.expiresInMinutes,
    message: `Verification code sent to ${user.email}.`,
  };
}

// Store registration data in a pending row (no salons/users row yet) and send an OTP.
async function createPendingRegistration({
  role,
  fullName,
  salonName = null,
  email,
  phone = null,
  passwordHash = null,
  acceptedTerms = false,
  address = null,
  city = null,
  state = null,
  pincode = null,
  latitude = null,
  longitude = null,
}) {
  const otp = generateOtp();
  const otpHash = await hashOtp(otp);
  const expiresAt = new Date(Date.now() + config.otp.expiresInMinutes * 60_000);

  const { rows } = await query(
    `INSERT INTO pending_registrations
       (role, full_name, salon_name, email, phone, password_hash, accepted_terms_at,
        address, city, state, pincode, latitude, longitude, otp_hash, otp_expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     ON CONFLICT (lower(email)) DO UPDATE SET
       role = EXCLUDED.role, full_name = EXCLUDED.full_name,
       salon_name = EXCLUDED.salon_name, phone = EXCLUDED.phone,
       password_hash = EXCLUDED.password_hash, accepted_terms_at = EXCLUDED.accepted_terms_at,
       address = EXCLUDED.address, city = EXCLUDED.city, state = EXCLUDED.state,
       pincode = EXCLUDED.pincode, latitude = EXCLUDED.latitude,
       longitude = EXCLUDED.longitude, otp_hash = EXCLUDED.otp_hash,
       otp_expires_at = EXCLUDED.otp_expires_at, attempts = 0,
       last_otp_at = now(), created_at = now()
     RETURNING id, email`,
    [
      role, fullName, salonName, email, phone, passwordHash,
      acceptedTerms ? new Date() : null,
      address, city, state, pincode, latitude, longitude, otpHash, expiresAt,
    ]
  );
  const pending = rows[0];
  try {
    await sendOtpEmail({
      to: pending.email,
      otp,
      salonName: salonName || 'SalonStudio',
      expiresInMinutes: config.otp.expiresInMinutes,
    });
  } catch (_err) {
    await query('DELETE FROM pending_registrations WHERE id = $1', [pending.id]);
    throw new ApiError(502, 'Unable to send the verification email.', {
      code: 'MAIL_DELIVERY_FAILED',
    });
  }
  return {
    verificationToken: signVerificationToken(pending, { pending: true }),
    email: pending.email,
    expiresIn: config.otp.expiresInMinutes,
    message: `Verification code sent to ${pending.email}.`,
  };
}

// Verify OTP for a pending registration and create the real account atomically.
async function verifyPendingRegistration(payload, otp, res) {
  const pendingId = Number(payload.sub);
  if (!Number.isInteger(pendingId)) {
    throw new ApiError(400, 'Your verification session expired. Please sign up again.', {
      code: 'INVALID_VERIFICATION_TOKEN',
    });
  }
  const { rows } = await query(
    'SELECT * FROM pending_registrations WHERE id = $1',
    [pendingId]
  );
  const pending = rows[0];
  if (!pending) {
    throw new ApiError(400, 'Your verification session expired. Please sign up again.', {
      code: 'INVALID_VERIFICATION_TOKEN',
    });
  }
  const { rows: existing } = await query(
    'SELECT id, role FROM users WHERE lower(email) = $1',
    [pending.email]
  );
  if (existing.length) {
    await query('DELETE FROM pending_registrations WHERE id = $1', [pendingId]);
    throw new ApiError(409, 'An account with this email already exists.', {
      code: 'EMAIL_IN_USE',
    });
  }
  if (new Date(pending.otp_expires_at).getTime() < Date.now()) {
    throw new ApiError(400, 'This code has expired. Request a new one.', {
      code: 'OTP_EXPIRED',
      fieldErrors: { otp: 'This code has expired. Request a new one.' },
    });
  }
  if (pending.attempts >= config.otp.maxAttempts) {
    throw new ApiError(429, 'Too many attempts. Request a new code.', {
      code: 'OTP_ATTEMPTS_EXCEEDED',
    });
  }
  if (!(await verifyOtp(otp, pending.otp_hash))) {
    await query(
      'UPDATE pending_registrations SET attempts = attempts + 1 WHERE id = $1',
      [pendingId]
    );
    throw new ApiError(400, 'Incorrect verification code.', {
      code: 'OTP_MISMATCH',
      fieldErrors: { otp: 'Incorrect verification code.' },
    });
  }

  const client = await pool.connect();
  let user;
  try {
    await client.query('BEGIN');
    let salonId = null;
    let salonName = null;
    if (pending.role === 'owner') {
      const lat = pending.latitude != null ? Number(pending.latitude) : null;
      const lng = pending.longitude != null ? Number(pending.longitude) : null;
      const salonResult = await client.query(
        `INSERT INTO salons
           (name, address, city, state, pincode, latitude, longitude, location)
         VALUES ($1,$2,$3,$4,$5,$6::numeric,$7::numeric,
           CASE WHEN $6::numeric IS NOT NULL AND $7::numeric IS NOT NULL
             THEN ST_SetSRID(ST_MakePoint($7::numeric::double precision, $6::numeric::double precision), 4326)
             ELSE NULL END)
         RETURNING id, name`,
        [
          pending.salon_name || `${pending.full_name}'s Salon`,
          pending.address, pending.city, pending.state, pending.pincode,
          lat, lng,
        ]
      );
      salonId = salonResult.rows[0].id;
      salonName = salonResult.rows[0].name;
    }
    const userResult = await client.query(
      `INSERT INTO users
         (salon_id, full_name, email, password_hash, phone, role, accepted_terms_at, email_verified_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,now())
       RETURNING id, salon_id, full_name, email, phone, role, email_verified_at`,
      [
        salonId, pending.full_name, pending.email, pending.password_hash,
        pending.phone, pending.role, pending.accepted_terms_at,
      ]
    );
    user = { ...userResult.rows[0], salon_name: salonName };
    await client.query('DELETE FROM pending_registrations WHERE id = $1', [pendingId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      throw new ApiError(409, 'An account with this email already exists.', {
        code: 'EMAIL_IN_USE',
      });
    }
    throw err;
  } finally {
    client.release();
  }
  res.json(tokenResponse(user));
}

// Generate, store (hashed) and email a fresh code. `executor` is a pg client
// during registration and the shared pool for login/resend.
async function issueOtp(userId, email, salonName, executor = query) {
  const otp = generateOtp();
  const otpHash = await hashOtp(otp);
  const expiresAt = new Date(
    Date.now() + config.otp.expiresInMinutes * 60_000
  );

  await executor('DELETE FROM email_otps WHERE user_id = $1', [userId]);
  await executor(
    `INSERT INTO email_otps (user_id, email, otp_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, email, otpHash, expiresAt]
  );
  try {
    await sendOtpEmail({
      to: email,
      otp,
      salonName,
      expiresInMinutes: config.otp.expiresInMinutes,
    });
  } catch (err) {
    throw new ApiError(502, 'Unable to send the verification email.', {
      code: 'MAIL_DELIVERY_FAILED',
    });
  }
}

async function assertResendAllowed(userId) {
  const { rows } = await query(
    'SELECT created_at FROM email_otps WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
    [userId]
  );
  const last = rows[0];
  if (
    last &&
    Date.now() - new Date(last.created_at).getTime() <
      config.otp.resendCooldownSeconds * 1000
  ) {
    throw new ApiError(429, 'Please wait before requesting another code.', {
      code: 'OTP_TOO_SOON',
    });
  }
}

async function findUserById(userId) {
  const { rows } = await query(
    `SELECT u.*, s.name AS salon_name
       FROM users u LEFT JOIN salons s ON s.id = u.salon_id
      WHERE u.id = $1`,
    [userId]
  );
  return rows[0];
}

// GET /auth — legacy status probe kept for existing integrations.
async function status(_req, res) {
  res.json({
    message: 'SalonStudio auth API',
    endpoints: [
      'POST /register',
      'POST /customer-register',
      'POST /customer-login',
      'POST /verify-otp',
      'POST /resend-otp',
      'POST /login',
      'GET /me',
    ],
  });
}

// POST /api/v1/auth/register
// Stores registration data in pending_registrations only; salon + owner are
// created only after verify-otp confirms the email code.
async function register(req, res) {
  const input = validateRegister(req.body);
  const { rows: existing } = await query(
    'SELECT id, role FROM users WHERE lower(email) = $1',
    [input.email]
  );
  if (existing.length) {
    throw new ApiError(409, 'An account with this email already exists.', {
      code: 'EMAIL_IN_USE',
      fieldErrors: { email: 'This email is already registered.' },
    });
  }
  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
  const verification = await createPendingRegistration({
    role: 'owner',
    fullName: input.fullName,
    salonName: input.salonName || `${input.fullName}'s Salon`,
    email: input.email,
    passwordHash,
    acceptedTerms: input.acceptedTerms,
    address: input.address,
    city: input.city,
    state: input.state,
    pincode: input.pincode,
    latitude: input.latitude,
    longitude: input.longitude,
  });
  res.status(202).json(verification);
}

// POST /api/v1/auth/verify-otp
async function verifyOtpCode(req, res) {
  const { verificationToken, otp, code } = req.body || {};
  const otpValue = otp ?? code;
  if (!isValidOtp(otpValue)) {
    throw new ApiError(400, 'Enter the 6-digit verification code.', {
      code: 'INVALID_OTP_FORMAT',
      fieldErrors: { otp: 'Enter the 6-digit verification code.' },
    });
  }
  let payload;
  try {
    payload = verificationToken ? verifyVerificationToken(verificationToken) : null;
  } catch (_err) {
    payload = null;
  }
  if (!payload) {
    throw new ApiError(400, 'Your verification session expired. Please sign up again.', {
      code: 'INVALID_VERIFICATION_TOKEN',
    });
  }

  if (payload.pending) {
    return verifyPendingRegistration(payload, otpValue, res);
  }

  const userId = Number(payload.sub);
  const user = Number.isInteger(userId) ? await findUserById(userId) : null;
  if (!user) {
    throw new ApiError(404, 'Account not found.', { code: 'ACCOUNT_NOT_FOUND' });
  }
  // Idempotent: a verified user can exchange the token for an access JWT.
  // The database role is never changed — only the token records which app
  // this login came from.
  if (user.email_verified_at) {
    return res.json(tokenResponse(user, requestAppRole(req, payload)));
  }

  const { rows } = await query(
    `SELECT * FROM email_otps
      WHERE user_id = $1 AND consumed_at IS NULL
      ORDER BY created_at DESC LIMIT 1`,
    [userId]
  );
  const record = rows[0];
  if (!record || new Date(record.expires_at).getTime() < Date.now()) {
    throw new ApiError(400, 'This code has expired. Request a new one.', {
      code: 'OTP_EXPIRED',
      fieldErrors: { otp: 'This code has expired. Request a new one.' },
    });
  }
  if (record.attempts >= config.otp.maxAttempts) {
    throw new ApiError(429, 'Too many attempts. Request a new code.', {
      code: 'OTP_ATTEMPTS_EXCEEDED',
    });
  }
  if (!(await verifyOtp(otpValue, record.otp_hash))) {
    await query('UPDATE email_otps SET attempts = attempts + 1 WHERE id = $1', [
      record.id,
    ]);
    throw new ApiError(400, 'Incorrect verification code.', {
      code: 'OTP_MISMATCH',
      fieldErrors: { otp: 'Incorrect verification code.' },
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'UPDATE users SET email_verified_at = now() WHERE id = $1 AND email_verified_at IS NULL',
      [userId]
    );
    await client.query('DELETE FROM email_otps WHERE user_id = $1', [userId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  user.email_verified_at = new Date();
  res.json(tokenResponse(user, requestAppRole(req, payload)));
}

// POST /api/v1/auth/customer-register
// Customer-facing registration: creates a user in the users table with
// role='customer' (no salon ownership), emails an OTP, and returns a
// short-lived verification token. An access JWT is issued only after
// verify-otp succeeds.
async function customerRegister(req, res) {
  const { fullName, email, phone } = req.body || {};
  const fieldErrors = {};

  const name = typeof fullName === 'string' ? fullName.trim() : '';
  const emailNorm = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const phoneNorm = typeof phone === 'string' ? phone.replace(/\D/g, '') : '';

  if (!/^[A-Za-z][A-Za-z\s'\-\.]{1,118}$/.test(name)) {
    fieldErrors.fullName = 'Enter your full name (2–120 characters).';
  }
  if (!emailNorm || emailNorm.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
    fieldErrors.email = 'Enter a valid email address.';
  }
  if (!/^[6-9]\d{9}$/.test(phoneNorm)) {
    fieldErrors.phone = 'Enter a valid 10-digit mobile number.';
  }
  if (Object.keys(fieldErrors).length) {
    throw new ApiError(400, 'Validation failed', {
      code: 'VALIDATION_ERROR',
      fieldErrors,
    });
  }

  // Check if email already exists (any role).
  const { rows: existing } = await query(
    'SELECT id, role FROM users WHERE lower(email) = $1',
    [emailNorm],
  );
  if (existing.length > 0) {
    const existingRole = existing[0].role;
    let message, fieldMessage;
    if (existingRole === 'customer') {
      message = 'This email is already registered as a customer.';
      fieldMessage = 'This email is already registered. Please login instead.';
    } else {
      message = `This email is already registered as ${existingRole}.`;
      fieldMessage = `This email is registered as a ${existingRole}. Customer registration requires a different email.`;
    }
    throw new ApiError(409, message, {
      code: 'EMAIL_IN_USE',
      fieldErrors: { email: fieldMessage },
    });
  }

  const verification = await createPendingRegistration({
    role: 'customer',
    fullName: name,
    email: emailNorm,
    phone: phoneNorm,
    acceptedTerms: true,
  });
  res.status(202).json(verification);
}

// POST /api/v1/auth/customer-login
// Customer-facing login: sends OTP to email, no password required.
// Returns verification token; access JWT is issued after verify-otp succeeds.
async function customerLogin(req, res) {
  const { email } = req.body || {};
  const fieldErrors = {};

  const emailNorm = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!emailNorm || emailNorm.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
    fieldErrors.email = 'Enter a valid email address.';
  }
  if (Object.keys(fieldErrors).length) {
    throw new ApiError(400, 'Validation failed', {
      code: 'VALIDATION_ERROR',
      fieldErrors,
    });
  }

  // First, check if email exists with any role.
  const { rows: allUsers } = await query(
    'SELECT id, role FROM users WHERE lower(email) = $1',
    [emailNorm],
  );

  if (allUsers.length === 0) {
    // Email doesn't exist at all.
    throw new ApiError(404, 'No account found with this email.', {
      code: 'CUSTOMER_NOT_FOUND',
      fieldErrors: { email: 'No account found. Please sign up first.' },
    });
  }

  // Any existing account with this email can sign in from salon-app.
  // The database role stays exactly as it was first created; only the token
  // records the 'customer' app context supplied in the login payload.
  const { rows } = await query(
    `SELECT id, salon_id, full_name, email, phone, role, email_verified_at
       FROM users
      WHERE lower(email) = $1`,
    [emailNorm],
  );
  const user = rows[0];

  // Send OTP (always, even if already verified — for login purposes).
  await assertResendAllowed(user.id);
  await issueOtp(user.id, user.email, 'SalonStudio');

  const appRole = requestAppRole(req) || 'customer';
  res.status(202).json(verificationResponse(user, { app: appRole }));
}

// POST /api/v1/auth/resend-otp
async function resendCode(req, res) {
  let payload;
  try {
    payload = verifyVerificationToken(req.body?.verificationToken);
  } catch (_err) {
    throw new ApiError(400, 'Your verification session expired. Please sign up again.', {
      code: 'INVALID_VERIFICATION_TOKEN',
    });
  }
  if (payload.pending) {
    const pendingId = Number(payload.sub);
    const { rows } = await query(
      'SELECT id, email, salon_name, last_otp_at FROM pending_registrations WHERE id = $1',
      [pendingId]
    );
    const pending = rows[0];
    if (!pending) {
      throw new ApiError(400, 'Your verification session expired. Please sign up again.', {
        code: 'INVALID_VERIFICATION_TOKEN',
      });
    }
    if (Date.now() - new Date(pending.last_otp_at).getTime() <
        config.otp.resendCooldownSeconds * 1000) {
      throw new ApiError(429, 'Please wait before requesting another code.', {
        code: 'OTP_TOO_SOON',
      });
    }
    const otp = generateOtp();
    const otpHash = await hashOtp(otp);
    const expiresAt = new Date(Date.now() + config.otp.expiresInMinutes * 60_000);
    await query(
      `UPDATE pending_registrations
          SET otp_hash = $1, otp_expires_at = $2, attempts = 0, last_otp_at = now()
        WHERE id = $3`,
      [otpHash, expiresAt, pendingId]
    );
    try {
      await sendOtpEmail({
        to: pending.email,
        otp,
        salonName: pending.salon_name || 'SalonStudio',
        expiresInMinutes: config.otp.expiresInMinutes,
      });
    } catch (_err) {
      throw new ApiError(502, 'Unable to send the verification email.', {
        code: 'MAIL_DELIVERY_FAILED',
      });
    }
    return res.json({
      message: `A new code was sent to ${pending.email}.`,
      expiresIn: config.otp.expiresInMinutes,
    });
  }
  const userId = Number(payload.sub);
  const user = Number.isInteger(userId) ? await findUserById(userId) : null;
  if (!user) {
    throw new ApiError(404, 'Account not found.', { code: 'ACCOUNT_NOT_FOUND' });
  }
  const appRole = requestAppRole(req, payload) || 'owner';
  if (user.email_verified_at && appRole !== 'customer') {
    throw new ApiError(400, 'This email is already verified.', {
      code: 'ALREADY_VERIFIED',
    });
  }

  await assertResendAllowed(userId);
  await issueOtp(userId, user.email, user.salon_name);
  res.json({
    message: `A new code was sent to ${user.email}.`,
    expiresIn: config.otp.expiresInMinutes,
  });
}

// POST /api/v1/auth/login
async function login(req, res) {
  const { email, password } = validateLogin(req.body);
  const { rows } = await query(
    `SELECT u.id, u.salon_id, u.full_name, u.email, u.password_hash, u.role,
            u.email_verified_at, s.name AS salon_name
       FROM users u
       LEFT JOIN salons s ON s.id = u.salon_id
      WHERE lower(u.email) = $1`,
    [email]
  );
  const user = rows[0];
  const passwordMatches = await bcrypt.compare(
    password,
    user && user.password_hash ? user.password_hash : DUMMY_HASH
  );
  if (!user || !passwordMatches) {
    throw new ApiError(401, 'Invalid email or password.', {
      code: 'INVALID_CREDENTIALS',
    });
  }
  const appRole = requestAppRole(req) || 'owner';
  if (!user.email_verified_at) {
    await assertResendAllowed(user.id);
    await issueOtp(user.id, user.email, user.salon_name);
    return res.status(403).json({
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Please verify your email to continue.',
      ...verificationResponse(user, { app: appRole }),
    });
  }

  // Never modify users.role on login — the DB role stays as first created.
  // Only the issued access token carries the app context from the payload.
  await query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
  res.json(tokenResponse(user, appRole));
}

// GET /api/v1/auth/me — requires Bearer JWT.
// Includes onboarding completion so the client can gate the onboarding flow:
// a salon must finish onboarding before reaching the dashboard or subscription.
async function me(req, res) {
  const { rows } = req.user.salon_id != null
    ? await query(
        `SELECT s.onboarding_completed_at IS NOT NULL AS onboarding_complete
           FROM salons s WHERE s.id = $1`,
        [req.user.salon_id]
      )
    : { rows: [] };
  res.json({
    user: publicUser(req.user),
    onboardingComplete: Boolean(rows[0]?.onboarding_complete),
  });
}

// POST /api/v1/auth/logout — revokes the presented access token until its
// natural expiry. Only the SHA-256 hash is stored (never the raw token), and
// expired denylist rows are pruned on every call so the table stays tiny.
async function logout(req, res) {
  // requireAuth already verified the token and stashed the raw value.
  const rawToken = req.authToken;
  if (!rawToken) {
    throw new ApiError(401, 'Invalid or expired access token.', {
      code: 'INVALID_TOKEN',
    });
  }

  const userId = Number(req.user.id);
  const expiresAt = req.tokenPayload?.exp
    ? new Date(req.tokenPayload.exp * 1000)
    : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await query('DELETE FROM auth_token_denylist WHERE expires_at <= now()');
  await query(
    `INSERT INTO auth_token_denylist (token_hash, user_id, expires_at)
     VALUES ($1, $2, $3)
     ON CONFLICT (token_hash) DO NOTHING`,
    [hashToken(rawToken), userId, expiresAt],
  );
  res.json({ message: 'Logged out.' });
}

// POST /api/v1/auth/lock — lock the current session so no further
// actions are permitted until unlocked. The UI can show a locked
// state to staff stepping away from a shared device.
async function lock(req, res) {
  const userId = Number(req.user.id);
  await query('UPDATE users SET is_locked = true WHERE id = $1', [userId]);
  res.json({ message: 'Session locked.', is_locked: true });
}

// POST /api/v1/auth/unlock — unlock the current session.
async function unlock(req, res) {
  const userId = Number(req.user.id);
  await query('UPDATE users SET is_locked = false WHERE id = $1', [userId]);
  res.json({ message: 'Session unlocked.', is_locked: false });
}

module.exports = {
  status,
  register,
  verifyOtp: verifyOtpCode,
  resendOtp: resendCode,
  customerRegister,
  customerLogin,
  login,
  me,
  logout,
  lock,
  unlock,
};
