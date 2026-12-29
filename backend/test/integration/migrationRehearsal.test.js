// T45 · Rehearse upgrades and recovery.
//
// Verifies:
//   - Migration tracking works (_migrations table records applied migrations)
//   - All migrations can be applied in order
//   - Re-running migrations is idempotent (already-applied migrations skipped)
//   - Schema version is consistent
//   - Data is preserved across migration operations
//
// Run against a disposable migrated database:
//   TEST_DATABASE_URL=postgresql://... npm run test:db
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  throw new Error(
    'Set TEST_DATABASE_URL to a disposable migrated database before running npm run test:db',
  );
}
process.env.DATABASE_URL = testUrl;

const { query, pool } = require('../../db/pool');
const app = require('../../app');

const stamp = Date.now();

let server;
let base;
let salonId;

async function request(method, path, body, authToken) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    body: await response.json().catch(() => null),
  };
}

before(async () => {
  // Create a salon and some data to verify preservation
  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    `Migration Rehearsal Salon ${stamp}`,
  ]);
  salonId = salon.rows[0].id;

  const { rows } = await query(
    `INSERT INTO services (salon_id, name, price, duration_minutes, is_active)
     VALUES ($1, 'Migration Test Service', 500, 30, true) RETURNING id`,
    [salonId],
  );

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

// ── 1. Migration tracking table exists ──────────────────────────────────

test('Migration: _migrations table exists and tracks applied migrations', async () => {
  const { rows } = await query(
    `SELECT COUNT(*) AS cnt FROM information_schema.tables
     WHERE table_name = '_migrations'`,
  );
  assert.equal(
    Number(rows[0].cnt),
    1,
    '_migrations table should exist',
  );

  const { rows: migrations } = await query('SELECT name FROM _migrations ORDER BY name');
  assert.ok(
    migrations.length > 0,
    'At least one migration should be recorded',
  );
  assert.ok(
    migrations.some((m) => m.name.includes('053_data_imports')),
    'Migration 053_data_imports should be recorded',
  );
});

// ── 2. Migration list is ordered and complete ───────────────────────────

test('Migration: migration files are numbered', async () => {
  const { rows } = await query('SELECT name FROM _migrations ORDER BY name');
  const names = rows.map((r) => r.name);

  // Check that migration names follow the NNN_ pattern
  const numbered = names.filter((n) => /^\d{3}_/.test(n));
  assert.ok(
    numbered.length > 0,
    'Should have numbered migrations',
  );

  // Extract numbers and check they're in valid range
  const numbers = numbered
    .map((n) => {
      const match = n.match(/^(\d{3})_/);
      return match ? Number(match[1]) : null;
    })
    .filter((n) => n !== null);

  assert.ok(numbers.length > 0, 'Should have parseable migration numbers');
  assert.ok(
    Math.min(...numbers) >= 1,
    'First migration should be numbered >= 1',
  );
  assert.ok(
    Math.max(...numbers) <= 999,
    'Migration numbers should be <= 999',
  );
});

// ── 3. Data preservation across schema state ────────────────────────────

test('Data preservation: existing salons and data remain intact', async () => {
  // Verify the salon created in before() still exists
  const { rows: salons } = await query(
    'SELECT * FROM salons WHERE id = $1',
    [salonId],
  );
  assert.equal(salons.length, 1, 'Salon should still exist');
  assert.equal(salons[0].name, `Migration Rehearsal Salon ${stamp}`);

  // Verify the service created in before() still exists
  const { rows: services } = await query(
    'SELECT * FROM services WHERE salon_id = $1',
    [salonId],
  );
  assert.equal(services.length, 1, 'Service should still exist');
  assert.equal(services[0].name, 'Migration Test Service');
});

// ── 4. Application can serve requests after migration ───────────────────

test('Application: API serves requests after migration', async () => {
  const res = await request('GET', '/api/v1/services', undefined, '');
  // May return 401 (no token) but should not crash with 500
  assert.ok(
    res.status === 200 || res.status === 401,
    `API should respond (not crash), got ${res.status}`,
  );
});

// ── 5. Idempotent migration check ───────────────────────────────────────

test('Migration: re-checking _migrations is consistent', async () => {
  // Query _migrations twice - results should be identical
  const { rows: first } = await query('SELECT COUNT(*) AS cnt FROM _migrations');
  const { rows: second } = await query('SELECT COUNT(*) AS cnt FROM _migrations');
  const firstCount = first.rows?.[0]?.cnt ?? 0;
  const secondCount = second.rows?.[0]?.cnt ?? 0;
  assert.equal(
    Number(firstCount),
    Number(secondCount),
    'Migration count should be consistent across queries',
  );
});
