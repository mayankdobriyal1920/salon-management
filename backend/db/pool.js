const { Pool } = require('pg');
const config = require('../config');

// A single shared pool for the whole process.
const pool = new Pool({
  connectionString: config.database.url,
  // Enable for production / hosted providers such as Supabase:
  // ssl: config.env === 'production' ? { rejectUnauthorized: false } : undefined,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

// Surface idle/client errors instead of letting them crash the process silently.
pool.on('error', (err) => {
  console.error('[pg] unexpected pool error:', err.message);
});

/** Run a parameterized SQL query against the pool. */
function query(text, params) {
  return pool.query(text, params);
}

/** Lightweight connectivity probe. Resolves true/false, never throws. */
async function checkConnection() {
  try {
    const res = await pool.query('SELECT 1 AS ok');
    return Boolean(res && res.rows);
  } catch (_err) {
    return false;
  }
}

module.exports = { pool, query, checkConnection };