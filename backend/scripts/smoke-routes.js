// T01 — route map + smoke probe for SalonStudio.
//
// Usage:
//   TEST_DATABASE_URL=postgresql://... npm run smoke:routes
//
// Boots the real Express app on an ephemeral port against the disposable
// test database, logs in with a fixture owner account (proving the login
// path works end to end), enumerates every registered route and probes all
// GET endpoints with the fixture bearer token. Write routes are listed as
// "declared" (probing them would mutate fixture data).
//
// Output: a markdown table mapping method + path -> observed status.
// Status legend: 2xx/404 = route wired (404 just means no record with the
// placeholder id), 401/403 = auth-gated and responding, 5xx = broken.

const url = new URL(process.env.TEST_DATABASE_URL || '');
const dbName = url.pathname.replace(/^\//, '');

if (!process.env.TEST_DATABASE_URL) {
  console.error('Set TEST_DATABASE_URL to a disposable migrated database first.');
  process.exit(1);
}
if (!/_test$/.test(dbName)) {
  console.error(`Refusing to run against "${dbName}" (name must end in "_test").`);
  process.exit(1);
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

const app = require('../app');
const routes = require('../routes');

const OWNER_EMAIL = 'owner-alpha@fixture.salondesk.test';
const OWNER_PASSWORD = 'Fixture#2026';

// Collect {method, path} for every registered route.
// Express 5 layers expose the mount path as `rawPath` and leaf routes as
// `layer.route` with `.path` and `.methods`.
function collectRoutes(router, prefix, out) {
  for (const layer of router.stack) {
    if (layer.route) {
      for (const method of Object.keys(layer.route.methods)) {
        out.push({ method: method.toUpperCase(), path: prefix + layer.route.path });
      }
    } else if (layer.name === 'router' && layer.handle && layer.handle.stack) {
      collectRoutes(layer.handle, prefix + (layer.rawPath || ''), out);
    }
  }
  return out;
}

async function main() {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  // 1. Login through the real API — reproducible login method for fixtures.
  const loginRes = await fetch(`${base}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: OWNER_EMAIL, password: OWNER_PASSWORD }),
  });
  const loginBody = await loginRes.json();
  if (!loginRes.ok || !loginBody.token) {
    console.error(`Fixture login failed: HTTP ${loginRes.status} ${JSON.stringify(loginBody)}`);
    server.close();
    process.exit(1);
  }
  const token = loginBody.token;
  console.log(`Login OK for ${OWNER_EMAIL} (salon "${loginBody.user.salonName}")\n`);

  // 2. Enumerate + probe.
  const all = collectRoutes(routes, '', []);
  const seen = new Set();
  const results = [];

  for (const route of all) {
    const key = `${route.method} ${route.path}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (route.method === 'GET') {
      // Substitute path params with a placeholder id; 404 still proves the
      // handler runs. Never substitute unknown filters.
      const path = route.path.replace(/:[A-Za-z_]+/g, '1');
      try {
        const res = await fetch(base + path, {
          headers: { Authorization: `Bearer ${token}` },
        });
        results.push({ ...route, path, status: String(res.status) });
      } catch (err) {
        results.push({ ...route, path, status: `ERR ${err.message}` });
      }
    } else {
      results.push({ ...route, path: route.path, status: 'declared (write)' });
    }
  }

  results.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
  console.log('| Method | Path | Status |');
  console.log('|---|---|---|');
  for (const r of results) {
    console.log(`| ${r.method} | \`${r.path}\` | ${r.status} |`);
  }

  const broken = results.filter((r) => /^5|^ERR/.test(r.status));
  console.log(`\nTotal routes: ${results.length} · GETs probed: ${results.filter((r) => r.status !== 'declared (write)').length} · server errors: ${broken.length}`);

  server.close();
  const { pool } = require('../db/pool');
  await pool.end();
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});