/**
 * Playwright API test helpers for signup / OTP / onboarding flow.
 * Loads `pg` from the backend's node_modules so no extra frontend dependency
 * is required. Supports local DB or DATABASE_URL environment override.
 */
import { createRequire } from 'node:module';
import path from 'node:path';

const backendRequire = createRequire(
  path.resolve(__dirname, '../../../backend/package.json')
);
const { Pool } = backendRequire('pg');

const DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/salon_management';

let pool: any = null;
function getPool() {
  if (!pool) pool = new Pool({ connectionString: DATABASE_URL });
  return pool;
}

export async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

export async function queryDb(sql: string, params: unknown[] = []) {
  return getPool().query(sql, params);
}

/** Delete any test accounts/salons created by a test run, by email prefix. */
export async function cleanupTestAccounts(emailPrefix: string) {
  await queryDb(`DELETE FROM pending_registrations WHERE lower(email) LIKE $1`, [`${emailPrefix}%`]);
  const { rows } = await queryDb(
    `DELETE FROM users WHERE lower(email) LIKE $1 RETURNING salon_id`,
    [`${emailPrefix}%`]
  );
  const salonIds = rows
    .map((r: any) => Number(r.salon_id))
    .filter((id: number) => Number.isInteger(id));
  if (salonIds.length) {
    await queryDb(`DELETE FROM salons WHERE id = ANY($1::bigint[])`, [salonIds]);
  }
  return { deletedUsers: rows.length, deletedSalons: salonIds.length };
}

/**
 * Overwrite the latest OTP hash for an email with a known plaintext code so
 * the test can complete /api/v1/auth/verify-otp without reading an email.
 */
export async function setKnownOtp(email: string, code = '123456') {
  const bcrypt = backendRequire('bcryptjs');
  const hash = await bcrypt.hash(code, 10);
  const lowerEmail = email.toLowerCase();
  const pending = await queryDb(
    `UPDATE pending_registrations SET otp_hash = $1, attempts = 0
      WHERE lower(email) = $2`,
    [hash, lowerEmail]
  );
  if (pending.rowCount > 0) return pending.rowCount;
  return queryDb(
    `UPDATE email_otps SET otp_hash = $1, attempts = 0, consumed_at = NULL
      WHERE lower(email) = $2 AND id = (
        SELECT id FROM email_otps WHERE lower(email) = $2
         ORDER BY created_at DESC LIMIT 1
      )`,
    [hash, lowerEmail]
  ).then((r: any) => r.rowCount);
}
