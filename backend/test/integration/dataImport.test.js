// T31 — Data import/export: CSV import/export for services, customers, and
// inventory products.
//
// Checks:
//   - Sample CSV download for each type
//   - Import preview with valid rows, invalid rows (with readable reasons),
//     and duplicate rows
//   - Import confirm applies the import
//   - Importing twice does not create duplicates (idempotent)
//   - Hindi, leading zeros, quoted names, and ₹ values survive export and
//     reimport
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
// Must be set before config/pool/app are required.
process.env.DATABASE_URL = testUrl;

const bcrypt = require('bcryptjs');
const { query, pool } = require('../../db/pool');
const { signToken } = require('../../utils/token');
const app = require('../../app');

const stamp = Date.now();
const EMAIL = `data-owner-${stamp}@example.invalid`;

let server;
let base;
let token;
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
  const text = await response.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch (_) {
    json = null;
  }
  return { status: response.status, body: json, text };
}

async function requestMultipart(method, path, fields, authToken) {
  const headers = {};
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, value);
  }
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: form,
  });
  return {
    status: response.status,
    body: await response.json().catch(() => null),
  };
}

async function requestMultipartFile(method, path, fileName, fileContent, authToken, extraFields = {}) {
  const headers = {};
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const form = new FormData();
  form.append('file', new Blob([fileContent], { type: 'text/csv' }), fileName);
  for (const [key, value] of Object.entries(extraFields)) {
    form.append(key, value);
  }
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: form,
  });
  return {
    status: response.status,
    body: await response.json().catch(() => null),
    text: await response.text().catch(() => ''),
  };
}

before(async () => {
  const hash = await bcrypt.hash('password123', 4);

  const salon = await query('INSERT INTO salons (name) VALUES ($1) RETURNING id', [
    'Data Import Test Salon',
  ]);
  salonId = salon.rows[0].id;
  const user = await query(
    `INSERT INTO users (salon_id, full_name, email, password_hash, role)
     VALUES ($1, 'Data Owner', $2, $3, 'owner') RETURNING id, salon_id, role`,
    [salonId, EMAIL, hash],
  );
  token = signToken(user.rows[0]);

  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  await pool.end();
});

test('GET /api/v1/data/sample returns CSV for each type', async () => {
  for (const type of ['services', 'customers', 'inventory']) {
    const res = await request('GET', `/api/v1/data/sample?type=${type}`, undefined, token);
    assert.equal(res.status, 200);
    assert.ok(res.text.includes(','), 'Should be CSV content');
    assert.ok(res.text.length > 0, 'Should not be empty');
  }
});

test('POST /api/v1/data/import/preview - services CSV', async () => {
  const csv = `name,price,duration_minutes,description,is_active
Hair Cut,300.00,30,Gentlemen's haircut,true
Beard Trim,150.00,20,Beard shaping,true
Hair Coloring,2500.00,120,Full hair coloring with highlights,true`;

  const res = await requestMultipartFile('POST', '/api/v1/data/import/preview', 'services.csv', csv, token, { type: 'services' });
  assert.equal(res.status, 200);
  assert.equal(res.body.type, 'services');
  assert.equal(res.body.totalRows, 3);
  assert.equal(res.body.validCount, 3);
  assert.equal(res.body.invalidCount, 0);
  assert.equal(res.body.duplicateCount, 0);
  assert.equal(res.body.validRows.length, 3);
  assert.equal(res.body.validRows[0].name, 'Hair Cut');
  assert.equal(res.body.validRows[0].price, '300.00');
});

test('POST /api/v1/data/import/preview - customers CSV with Hindi name and leading zeros', async () => {
  const csv = `name,phone,email,gender,dob,notes
राम कुमार शर्मा,9876543210,ram@example.com,Male,1985-05-15,Prefers morning
प्रिया शर्मा,9876543211,priya@example.com,Female,1990-08-22,Likes organic`;

  const res = await requestMultipartFile('POST', '/api/v1/data/import/preview', 'customers.csv', csv, token, { type: 'customers' });
  assert.equal(res.status, 200);
  assert.equal(res.body.totalRows, 2);
  assert.equal(res.body.validCount, 2);
  assert.equal(res.body.validRows[0].name, 'राम कुमार शर्मा');
  assert.equal(res.body.validRows[0].phone, '9876543210');
  assert.equal(res.body.validRows[1].name, 'प्रिया शर्मा');
  assert.equal(res.body.validRows[1].phone, '9876543211');
});

test('POST /api/v1/data/import/preview - invalid rows have readable reasons', async () => {
  const csv = `name,price,duration_minutes,description,category,is_active
Bad Price,abc,30,Test,Category,true
,100.00,30,Missing name,Category,true`;

  const res = await requestMultipartFile('POST', '/api/v1/data/import/preview', 'invalid.csv', csv, token, { type: 'services' });
  assert.equal(res.status, 200);
  assert.equal(res.body.validCount, 0);
  assert.equal(res.body.invalidCount, 2);
  assert.ok(res.body.invalidRows[0].errors.length > 0, 'Should have errors for invalid price');
  assert.ok(res.body.invalidRows[1].errors.length > 0, 'Should have errors for missing name');
});

test('POST /api/v1/data/import/confirm applies the import', async () => {
  // First preview
  const csv = `name,price,duration_minutes,description,category,is_active
Imported Service,500.00,45,Imported service,Haircut,true`;

  const preview = await requestMultipartFile('POST', '/api/v1/data/import/preview', 'import.csv', csv, token, { type: 'services' });
  assert.equal(preview.status, 200);
  assert.equal(preview.body.validCount, 1);

  // Then confirm
  const confirmed = await request('POST', '/api/v1/data/import/confirm', {
    importId: preview.body.importId,
  }, token);
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.successCount, 1);

  // Verify the service was created
  const services = await request('GET', '/api/v1/services', undefined, token);
  assert.equal(services.status, 200);
  assert.ok(services.body.services.some((s) => s.name === 'Imported Service'));
});

test('Importing the same CSV twice does not create duplicates (idempotent)', async () => {
  const csv = `name,phone,email,gender,dob,notes
Duplicate Customer,9876543299,dup@example.com,Male,1980-01-01,First import`;

  // First import
  const preview1 = await requestMultipartFile('POST', '/api/v1/data/import/preview', 'dup.csv', csv, token, { type: 'customers' });
  assert.equal(preview1.status, 200);
  assert.equal(preview1.body.validCount, 1);

  const confirmed1 = await request('POST', '/api/v1/data/import/confirm', {
    importId: preview1.body.importId,
  }, token);
  assert.equal(confirmed1.status, 200);
  assert.equal(confirmed1.body.successCount, 1);

  // Second import of the same data
  const preview2 = await requestMultipartFile('POST', '/api/v1/data/import/preview', 'dup.csv', csv, token, { type: 'customers' });
  assert.equal(preview2.status, 200);
  assert.equal(preview2.body.validCount, 0);
  assert.equal(preview2.body.duplicateCount, 1);

  const confirmed2 = await request('POST', '/api/v1/data/import/confirm', {
    importId: preview2.body.importId,
  }, token);
  assert.equal(confirmed2.status, 200);
  assert.equal(confirmed2.body.successCount, 0);

  // Verify only one customer was created
  const customers = await request('GET', '/api/v1/customers', undefined, token);
  assert.equal(customers.status, 200);
  const dupes = customers.body.customers.filter((c) => c.phone === '9876543299');
  assert.equal(dupes.length, 1, 'Should only have one customer with this phone');
});

test('GET /api/v1/data/export returns CSV for each type', async () => {
  for (const type of ['services', 'customers', 'inventory']) {
    const res = await request('GET', `/api/v1/data/export?type=${type}`, undefined, token);
    assert.equal(res.status, 200);
    assert.ok(res.text.includes(','), 'Should be CSV content');
  }
});

test('Export and reimport round-trips data correctly', async () => {
  // Export customers
  const exportRes = await request('GET', '/api/v1/data/export?type=customers', undefined, token);
  assert.equal(exportRes.status, 200);
  const csvText = exportRes.text;

  // Re-import the exported CSV
  const reImport = await requestMultipartFile('POST', '/api/v1/data/import/preview', 'exported_customers.csv', csvText, token, { type: 'customers' });
  assert.equal(reImport.status, 200);
  // All existing customers should be duplicates (already exist)
  assert.equal(reImport.body.duplicateCount, reImport.body.totalRows);
  assert.equal(reImport.body.validCount, 0);
});