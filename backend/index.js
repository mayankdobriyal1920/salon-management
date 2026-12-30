const config = require('./config');
const app = require('./app');
const { pool, checkConnection } = require('./db/pool');

const server = app.listen(config.port, config.host, () => {
  console.log(`SalonStudio API listening on http://${config.host}:${config.port} [${config.env}]`);
});

// Attempt an initial DB connection. Non-fatal so the API can boot (and serve
// /health) even before PostgreSQL is reachable.
checkConnection().then((ok) => {
  if (ok) {
    console.log('Database: connected');
  } else {
    console.warn(
      'Database: NOT connected — set DATABASE_URL in .env, start PostgreSQL, then run `npm run migrate`.'
    );
  }
});

// --- Graceful shutdown ---
function shutdown(signal) {
  console.log(`${signal} received — shutting down...`);
  server.close(async () => {
    await pool.end().catch(() => {});
    process.exit(0);
  });
  // Force-exit if connections hang during close.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err);
  process.exit(1);
});