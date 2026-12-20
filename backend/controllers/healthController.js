const { pool } = require('../db/pool');
const config = require('../config');

// GET /health
// Reports API + database status. Always returns 200 so the service can be
// probed even when the database is temporarily unreachable.
async function getHealth(_req, res) {
  const started = Date.now();
  let db = { status: 'disconnected' };

  try {
    await pool.query('SELECT 1 AS ok');
    db = { status: 'connected', latencyMs: Date.now() - started };
  } catch (err) {
    // pg can reject with an AggregateError (empty .message) when a connection is refused.
    const detail =
      err.message ||
      (err.errors && err.errors[0] && err.errors[0].message) ||
      err.code ||
      'connection failed';
    db = { status: 'disconnected', error: detail };
  }

  res.status(200).json({
    status: 'ok',
    service: 'salon-backend',
    env: config.env,
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    db,
  });
}

module.exports = { getHealth };