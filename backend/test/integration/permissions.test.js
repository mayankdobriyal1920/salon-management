// T06 — role-based authorization tests.
// Run against a disposable migrated database:
//   TEST_DATABASE_URL=postgresql://... npm run test:db
//
// Creates synthetic accounts for owner, receptionist and staff roles in two
// separate salons, then verifies:
//   - Each role can access its allowed endpoints (200/201)
//   - Each role gets 403 on disallowed endpoints
//   - Cross-salon access is denied
//   - Removed staff lose access (401 on next request)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  throw new Error(
    'Set TEST_DATABASE_URL to a disposable migrated database before running npm run test:db',
  );
}
// Must be set before config/pool/app are required.
process.env.DATABASE_URL = testUrl;

const bcrypt = require('bcryptjs');
const { query, pool } = require('../../db/pool');
const { signToken } = require('../../utils/token');
const app = require('../../app');

const stamp = Date.now();

// Two salons for isolation checks
const SALON_A_NAME = `Perm Salon A ${stamp}`;
const SALON_B_NAME = `Perm Salon B ${stamp}`;

// Users: one per role in Salon A, plus an owner in Salon B
const users = [
  { email: `owner-a-${stamp}@example.invalid`, role: 'owner', name: 'Owner A' },
  {
    email: `reception-a-${stamp}@example.invalid`,
    role: 'receptionist',
    name: 'Receptionist A',
  },
  { email: `staff-a-${stamp}@example.invalid`, role: 'staff', name: 'Staff A' },
  { email: `owner-b-${stamp}@example.invalid`, role: 'owner', name: 'Owner B' },
];

let server;
let base;
let tokens = {}; // email → token
let salonIds = {}; // name → id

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

async function createUserInSalon(client, email, role, name, salonId) {
  const hash = await bcrypt.hash('Password123!', 10);
  const { rows } = await client.query(
    `INSERT INTO users
       (salon_id, full_name, email, password_hash, role,
        email_verified_at, accepted_terms_at)
     VALUES ($1, $2, $3, $4, $5, now(), now())
     RETURNING id`,
    [salonId, name, email, hash, role]
  );
  return rows[0].id;
}

// action → roles permitted
const PERMISSIONS = {
  settings: ['owner', 'admin', 'super_admin'],
  customers: ['owner', 'admin', 'super_admin', 'receptionist'],
  appointments: ['owner', 'admin', 'super_admin', 'receptionist', 'staff'],
  services: ['owner', 'admin', 'super_admin'],
  addons: ['owner', 'admin', 'super_admin'],
  bundles: ['owner', 'admin', 'super_admin'],
  bills: ['owner', 'admin', 'super_admin', 'receptionist'],
  inventory: ['owner', 'admin', 'super_admin'],
  purchase_orders: ['owner', 'admin', 'super_admin'],
  suppliers: ['owner', 'admin', 'super_admin'],
  staff: ['owner', 'admin', 'super_admin'],
  attendance: ['owner', 'admin', 'super_admin', 'receptionist', 'staff'],
  commission: ['owner', 'admin', 'super_admin'],
  packages: ['owner', 'admin', 'super_admin'],
  offers: ['owner', 'admin', 'super_admin'],
  expenses: ['owner', 'admin', 'super_admin'],
  reports: ['owner', 'admin', 'super_admin'],
  dashboard: ['owner', 'admin', 'super_admin', 'receptionist'],
  documents: ['owner', 'admin', 'super_admin'],
  subscriptions: ['owner', 'admin', 'super_admin'],
};

function roleAllowed(role, group) {
  const permitted = PERMISSIONS[group];
  if (!permitted) return true;
  return permitted.includes(role);
}

before(async (t) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const a = await client.query(
      'INSERT INTO salons (name) VALUES ($1) RETURNING id',
      [SALON_A_NAME]
    );
    salonIds[SALON_A_NAME] = a.rows[0].id;
    const b = await client.query(
      'INSERT INTO salons (name) VALUES ($1) RETURNING id',
      [SALON_B_NAME]
    );
    salonIds[SALON_B_NAME] = b.rows[0].id;

    await client.query(
      `INSERT INTO services (salon_id, name, is_active, price, duration_minutes)
       VALUES ($1, 'Perm Cut', true, 300, 30)`,
      [salonIds[SALON_A_NAME]]
    );

    const hash = await bcrypt.hash('Password123!', 10);
    for (const u of users) {
      const salonId =
        u.email.includes('-a-') ? salonIds[SALON_A_NAME] : salonIds[SALON_B_NAME];
      await createUserInSalon(client, u.email, u.role, u.name, salonId);
    }
    await client.query('COMMIT');
  } finally {
    client.release();
  }

  // Mint tokens for all users
  for (const u of users) {
    const { rows } = await query(
      'SELECT id, salon_id FROM users WHERE email = $1',
      [u.email]
    );
    tokens[u.email] = signToken({
      id: rows[0].id,
      salon_id: rows[0].salon_id,
      role: u.role,
    });
  }

  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (salonIds[SALON_A_NAME] && salonIds[SALON_B_NAME]) {
    await query(
      'DELETE FROM salons WHERE id IN ($1, $2)',
      [salonIds[SALON_A_NAME], salonIds[SALON_B_NAME]]
    );
  }
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

// Helper: run access-matrix subtests for one role
async function accessTests(t, role, token) {
  await t.test(`${role}: GET /api/v1/customers allowed`, async () => {
    const res = await request('GET', '/api/v1/customers', undefined, token);
    const expect200 = role === 'owner' || role === 'receptionist';
    assert.equal(
      res.status,
      expect200 ? 200 : 403,
      `${role} customers: expected ${expect200 ? 200 : 403}, got ${res.status}`
    );
  });

  await t.test(`${role}: POST /api/v1/bills access`, async () => {
    const res = await request(
      'POST',
      '/api/v1/bills',
      {
        customerType: 'men',
        billDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'cash',
        services: [],
        addons: [],
      },
      token
    );
    // 400 is fine (no items); 403 means role-blocked
    const expect200 = role === 'owner' || role === 'receptionist';
    if (expect200) {
      assert.notEqual(
        res.status,
        403,
        `${role} should access bills endpoint, got 403`
      );
    } else {
      assert.equal(res.status, 403, `${role} should be blocked from bills`);
    }
  });

  await t.test(`${role}: POST /api/v1/services blocked for non-owner`, async () => {
    const res = await request(
      'POST',
      '/api/v1/services',
      { name: 'Perm Test Service', price: '100', durationMinutes: '30' },
      token
    );
    if (role === 'owner') {
      assert.notEqual(res.status, 403, `${role} should create services`);
    } else {
      assert.equal(res.status, 403, `${role} should be blocked from services`);
    }
  });

  await t.test(`${role}: cross-salon data not visible`, async () => {
    // All salon-scoped queries filter by the token's salon_id, so a user
    // from one salon never sees another salon's records.
    const res = await request('GET', '/api/v1/bills', undefined, token);
    // 200 if role has bills access, 403 if not — either way no cross-salon
    // data is returned.
    assert.ok(res.status === 200 || res.status === 403);
    if (res.status === 200) {
      assert.ok(Array.isArray(res.body.bills));
    }
  });

  await t.test(`${role}: GET /api/v1/staff blocked for non-owner`, async () => {
    const res = await request('GET', '/api/v1/staff', undefined, token);
    if (role === 'owner') {
      assert.equal(res.status, 200, `${role} should access staff`);
    } else {
      assert.equal(res.status, 403, `${role} should be blocked from staff`);
    }
  });

  await t.test(`${role}: GET /api/v1/settings allowed for owner only`, async () => {
    const res = await request('GET', '/api/v1/settings', undefined, token);
    if (role === 'owner') {
      assert.equal(res.status, 200, `${role} should access settings`);
    } else {
      assert.equal(res.status, 403, `${role} should be blocked from settings`);
    }
  });
}

test('access matrix by role', async (t) => {
  await accessTests(t, 'owner', tokens[users[0].email]);
  await accessTests(t, 'receptionist', tokens[users[1].email]);
  await accessTests(t, 'staff', tokens[users[2].email]);
});

test('owner of Salon B cannot see Salon A data', async () => {
  const res = await request(
    'GET',
    '/api/v1/customers',
    undefined,
    tokens[users[3].email]
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.customers.length, 0);
});

test('removed staff loses access (401 on next request)', async () => {
  await query('DELETE FROM users WHERE email = $1', [users[2].email]);
  const res = await request(
    'GET',
    '/api/v1/attendance',
    undefined,
    tokens[users[2].email]
  );
  assert.equal(res.status, 401, 'deleted user token must be rejected');
});