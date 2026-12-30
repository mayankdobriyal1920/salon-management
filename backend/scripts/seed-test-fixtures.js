// T01 — reproducible test-salon fixtures for SalonStudio.
//
// Usage:
//   TEST_DATABASE_URL=postgresql://... npm run seed:fixtures
//
// SAFETY: refuses to run unless TEST_DATABASE_URL points at a disposable
// database whose name ends in "_test". It never touches the dev or production
// database. Re-running the script resets the fixtures to the same state
// (previous fixture salons are deleted; all child rows cascade).
//
// Fixtures created (all synthetic, no real customer data):
//   Salon A "Fixture Salon Alpha" (fully set up):
//     - users: owner, receptionist, stylist (roles: owner/receptionist/staff)
//     - staff records: stylist + barber (service providers)
//     - 1 chair resource, 2 services, 1 inventory product, 1 customer
//   Salon B "Fixture Salon Beta" (minimal, for tenant-isolation checks):
//     - owner user + 1 distinct service
//
// All fixture accounts share the synthetic password printed at the end.
// These credentials are test-only and must never be used against real data.

if (!process.env.TEST_DATABASE_URL) {
  console.error(
    'Set TEST_DATABASE_URL to a disposable migrated database, e.g.\n' +
      '  TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/salondesk_test npm run seed:fixtures'
  );
  process.exit(1);
}

const url = new URL(process.env.TEST_DATABASE_URL);
const dbName = url.pathname.replace(/^\//, '');

if (!/_test$/.test(dbName)) {
  console.error(
    `Refusing to run: database "${dbName}" does not end in "_test".\n` +
      'This script only targets disposable test databases.'
  );
  process.exit(1);
}

// Must be set before config/pool are required.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

const bcrypt = require('bcryptjs');
const { pool } = require('../db/pool');

const FIXTURE_PASSWORD = 'Fixture#2026'; // synthetic, test-only
const SALON_A = 'Fixture Salon Alpha';
const SALON_B = 'Fixture Salon Beta';

async function resetFixtures(client) {
  // All salon-scoped tables cascade from salons (verified via pg_constraint).
  const { rowCount } = await client.query(
    'DELETE FROM salons WHERE name = ANY($1)',
    [[SALON_A, SALON_B]]
  );
  return rowCount;
}

async function createSalonA(client, passwordHash) {
  const { rows } = await client.query(
    'INSERT INTO salons (name) VALUES ($1) RETURNING id',
    [SALON_A]
  );
  const salonId = rows[0].id;

  await client.query(
    `INSERT INTO salon_settings
       (salon_id, working_days, opening_time, closing_time, total_staff,
        service_chairs, wash_stations, service_rooms, currency,
        invoice_prefix, gst_billing, inventory_tracking)
     VALUES ($1, ARRAY['Mon','Tue','Wed','Thu','Fri','Sat'], '09:00', '20:00',
             3, 1, 0, 0, 'INR', 'SD', false, true)`,
    [salonId]
  );
  // Mark onboarding complete so the salon behaves like a real started tenant.
  await client.query(
    'UPDATE salons SET setup_completed_at = now(), onboarding_completed_at = now() WHERE id = $1',
    [salonId]
  );

  const users = [
    { name: 'Fixture Owner', email: 'owner-alpha@fixture.salondesk.test', role: 'owner' },
    { name: 'Fixture Receptionist', email: 'reception-alpha@fixture.salondesk.test', role: 'receptionist' },
    { name: 'Fixture Stylist', email: 'stylist-alpha@fixture.salondesk.test', role: 'staff' },
  ];
  for (const u of users) {
    await client.query(
      `INSERT INTO users
         (salon_id, full_name, email, password_hash, role,
          email_verified_at, accepted_terms_at)
       VALUES ($1, $2, $3, $4, $5, now(), now())`,
      [salonId, u.name, u.email, passwordHash, u.role]
    );
  }

  const staff = [
    { name: 'Fixture Stylist', code: 'FX-A-001', phone: '9000000001', gender: 'Female', type: 'Full-time' },
    { name: 'Fixture Barber', code: 'FX-A-002', phone: '9000000002', gender: 'Male', type: 'Full-time' },
  ];
  for (const s of staff) {
    await client.query(
      `INSERT INTO staff
         (salon_id, name, employee_code, country_code, phone, gender,
          joining_date, is_active, staff_type)
       VALUES ($1, $2, $3, '+91', $4, $5, CURRENT_DATE, true, $6)`,
      [salonId, s.name, s.code, s.phone, s.gender, s.type]
    );
  }

  await client.query(
    `INSERT INTO resources (salon_id, name, kind) VALUES ($1, 'Chair 1', 'chair')`,
    [salonId]
  );

  const services = [
    { name: 'Hair Cut', price: 300, minutes: 30 },
    { name: 'Beard Trim', price: 150, minutes: 20 },
  ];
  for (const svc of services) {
    await client.query(
      `INSERT INTO services (salon_id, name, is_active, price, duration_minutes)
       VALUES ($1, $2, true, $3, $4)`,
      [salonId, svc.name, svc.price, svc.minutes]
    );
  }

  await client.query(
    `INSERT INTO inventory_products
       (salon_id, name, sku, brand, category, unit, quantity,
        reorder_level, reorder_quantity, unit_cost, selling_price,
        track_inventory, is_draft)
     VALUES ($1, 'Fixture Shampoo 500ml', 'FX-SHAM-500', 'FixtureBrand',
             'Hair Care', 'Bottle', 10, 2, 5, 150, 250, true, false)`,
    [salonId]
  );

  await client.query(
    `INSERT INTO app_users (salon_id, name, phone, gender)
     VALUES ($1, 'Ramesh Kumar', '9876543210', 'Male')`,
    [salonId]
  );

  // Active free-plan subscription: the app shell fails closed to
  // /subscription without one, so fixtures must be ready to use.
  await client.query(
    `INSERT INTO subscriptions (salon_id, plan_id, expires_at, amount_paid)
     SELECT $1, p.id, now() + make_interval(months => p.duration_months), p.price
       FROM plans p
      WHERE lower(p.code) = 'free' AND p.is_active`,
    [salonId]
  );

  return salonId;
}

async function createSalonB(client, passwordHash) {
  const { rows } = await client.query(
    'INSERT INTO salons (name) VALUES ($1) RETURNING id',
    [SALON_B]
  );
  const salonId = rows[0].id;

  await client.query(
    `INSERT INTO users
       (salon_id, full_name, email, password_hash, role,
        email_verified_at, accepted_terms_at)
     VALUES ($1, 'Beta Owner', 'owner-beta@fixture.salondesk.test', $2, 'owner',
             now(), now())`,
    [salonId, passwordHash]
  );
  // One distinct service proves cross-salon searches stay isolated.
  await client.query(
    `INSERT INTO services (salon_id, name, is_active, price, duration_minutes)
     VALUES ($1, 'Beta Facial', true, 500, 45)`,
    [salonId]
  );

  return salonId;
}

async function main() {
  const passwordHash = await bcrypt.hash(FIXTURE_PASSWORD, 10);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const removed = await resetFixtures(client);
    const salonA = await createSalonA(client, passwordHash);
    const salonB = await createSalonB(client, passwordHash);
    await client.query('COMMIT');

    console.log(`Reset: removed ${removed} previous fixture salon(s).`);
    console.log(`Salon A "${SALON_A}" id=${salonA}`);
    console.log(`Salon B "${SALON_B}" id=${salonB}`);
    console.log('Accounts (synthetic password: ' + FIXTURE_PASSWORD + ')');
    for (const email of [
      'owner-alpha@fixture.salondesk.test',
      'reception-alpha@fixture.salondesk.test',
      'stylist-alpha@fixture.salondesk.test',
      'owner-beta@fixture.salondesk.test',
    ]) {
      console.log(`  - ${email}`);
    }
    console.log(
      'Salon A contents: 3 users, 2 staff, 1 chair, 2 services ' +
        '(Hair Cut 300/30m, Beard Trim 150/20m), 1 product ' +
        '(Fixture Shampoo 500ml x10), 1 customer (Ramesh Kumar).'
    );
    console.log('Salon B contents: 1 owner, 1 service (Beta Facial 500/45m).');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});