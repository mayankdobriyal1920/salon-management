/**
 * Playwright tests for the complete SalonStudio signup + onboarding + customer
 * authentication flow. Tests run against the live backend API (Playwright
 * `request` context) and use a known-OTP helper for email verification.
 *
 * Run: npx playwright test tests/signup-onboarding-flow.test.ts
 * Env: BACKEND_URL (default http://localhost:4000), DATABASE_URL
 */

import { test, expect, type APIRequestContext } from '@playwright/test';
import { cleanupTestAccounts, closeDb, queryDb, setKnownOtp } from './fixtures/flow-db';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:4000';
const PREFIX = `pwflow${Date.now()}`;
const OWNER_EMAIL = `${PREFIX}-owner@salonstudio.space`;
const CUSTOMER_EMAIL = `${PREFIX}-customer@salonstudio.space`;

const OWNER_REGISTER = {
  fullName: 'Playwright Owner',
  email: OWNER_EMAIL,
  password: 'Password123!',
  acceptedTerms: true,
};

const SALON_SETUP = {
  salonName: 'Playwright Salon',
  salonType: 'Unisex Salon',
  category: 'Hair, Beauty & Grooming',
  gstType: 'Registered (with GST)',
  country: 'India',
  state: 'Maharashtra',
  city: 'Pune',
  address: '123 Test Road, Kothrud',
  pincode: '411038',
  phone: '9876543210',
  email: 'hello@playwrightsalon.in',
  staff: '5 – 10',
  chairs: '4',
  workingDays: 'Mon – Sun',
  opening: '10:00 AM',
  closing: '09:00 PM',
  timezone: 'Asia/Kolkata',
  latitude: 18.5204,
  longitude: 73.8567,
};

const BUSINESS_SETUP = {
  workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  opening: '10:00',
  closing: '21:00',
  totalStaff: 8,
  serviceChairs: 4,
  washStations: 2,
  serviceRooms: 1,
  services: [
    { name: 'Hair Cut', price: 250 },
    { name: 'Beard Trim', price: 100 },
    { name: 'Facial', price: 500 },
  ],
  currency: 'INR (₹)',
  invoicePrefix: 'SD',
  gstBilling: true,
  inventoryTracking: false,
};

async function post(request: APIRequestContext, path: string, data: unknown, token?: string) {
  return request.post(`${BACKEND_URL}${path}`, {
    data,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

async function get(request: APIRequestContext, path: string, token?: string) {
  return request.get(`${BACKEND_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

async function verifyOtp(request: APIRequestContext, verificationToken: string, code = '123456') {
  const res = await post(request, '/api/v1/auth/verify-otp', {
    verificationToken,
    otp: code,
  });
  expect(res.status(), await res.text()).toBe(200);
  return res.json();
}

test.describe('SalonStudio signup, onboarding & customer auth flows', () => {
  test.describe.configure({ mode: 'serial' });

  test.afterAll(async () => {
    await cleanupTestAccounts(PREFIX);
    await closeDb();
  });

  test('health endpoint responds', async ({ request }) => {
    const res = await get(request, '/health');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.db.status).toBe('connected');
  });

  test('owner signup (no salon/address/location) -> OTP -> JWT -> onboarding with location -> dashboard data', async ({ request }) => {
    // 1. Register with only fullName/email/password/acceptedTerms
    const regRes = await post(request, '/api/v1/auth/register', OWNER_REGISTER);
    expect(regRes.status(), await regRes.text()).toBe(202);
    const reg = await regRes.json();
    expect(reg.verificationToken).toBeTruthy();
    expect(reg.email).toBe(OWNER_EMAIL);

    // No users/salons saved before email OTP is verified
    const { rows: preUsers } = await queryDb('SELECT id FROM users WHERE lower(email) = $1', [OWNER_EMAIL]);
    expect(preUsers).toHaveLength(0);
    const { rows: prePending } = await queryDb('SELECT id FROM pending_registrations WHERE lower(email) = $1', [OWNER_EMAIL]);
    expect(prePending).toHaveLength(1);

    // 2. OTP verification issues an access JWT and creates the real accounts
    expect(await setKnownOtp(OWNER_EMAIL, '123456')).toBeGreaterThan(0);
    const auth = await verifyOtp(request, reg.verificationToken);
    expect(auth.token).toBeTruthy();
    expect(auth.user.role).toBe('owner');
    const token: string = auth.token;

    const { rows: createdSalons } = await queryDb(
      `SELECT id, name, address, latitude, longitude, location FROM salons WHERE id = (
         SELECT salon_id FROM users WHERE lower(email) = $1
       )`,
      [OWNER_EMAIL]
    );
    expect(createdSalons).toHaveLength(1);
    expect(createdSalons[0].name).toBeTruthy();
    expect(createdSalons[0].address || '').toBe('');
    expect(createdSalons[0].location).toBeNull();
    const { rows: postPending } = await queryDb('SELECT id FROM pending_registrations WHERE lower(email) = $1', [OWNER_EMAIL]);
    expect(postPending).toHaveLength(0);

    // 3. /auth/me works with the JWT
    const meRes = await get(request, '/api/v1/auth/me', token);
    expect(meRes.status(), await meRes.text()).toBe(200);
    const me = await meRes.json();
    expect(me.user.email).toBe(OWNER_EMAIL);
    expect(me.onboardingComplete).toBe(false);

    // 4. Onboarding step 1: salon profile
    const step1 = await post(request, '/api/v1/onboarding/salon', SALON_SETUP, token);
    expect(step1.status(), await step1.text()).toBe(200);
    const step1Body = await step1.json();
    expect(step1Body.salon.setupComplete).toBe(true);
    expect(step1Body.salon.name).toBe(SALON_SETUP.salonName);
    expect(step1Body.salon.latitude).toBeCloseTo(SALON_SETUP.latitude, 4);
    expect(step1Body.salon.longitude).toBeCloseTo(SALON_SETUP.longitude, 4);

    // Verify PostGIS location persisted from onboarding
    const { rows: locatedSalons } = await queryDb(
      'SELECT location FROM salons WHERE id = $1',
      [Number(step1Body.salon.id)]
    );
    expect(locatedSalons[0].location).toBeTruthy();

    // 5. Onboarding step 2: business setup
    const step2 = await post(request, '/api/v1/onboarding/business-setup', BUSINESS_SETUP, token);
    expect(step2.status(), await step2.text()).toBe(200);
    const step2Body = await step2.json();
    expect(step2Body.onboardingComplete).toBe(true);
    expect(step2Body.services).toHaveLength(BUSINESS_SETUP.services.length);
    expect(step2Body.settings.currency).toBe('INR');

    // 6. Onboarding status reflects completion
    const statusRes = await get(request, '/api/v1/onboarding/status', token);
    expect(statusRes.status(), await statusRes.text()).toBe(200);
    const status = await statusRes.json();
    expect(status.salon.onboardingComplete).toBe(true);
    expect(status.services).toHaveLength(BUSINESS_SETUP.services.length);

    // 7. /auth/me now reports onboardingComplete: true
    const meAfter = await (await get(request, '/api/v1/auth/me', token)).json();
    expect(meAfter.onboardingComplete).toBe(true);

    // 8. Dashboard & services are accessible post-onboarding
    const dash = await get(request, '/api/v1/dashboard', token);
    expect(dash.status(), await dash.text()).toBe(200);
    const services = await get(request, '/api/v1/services', token);
    expect(services.status(), await services.text()).toBe(200);
  });

  test('registration ignores legacy salon/address fields and alternate onboarding saves location', async ({ request }) => {
    const email = `${PREFIX}-alt@salonstudio.space`;
    // Old clients that still send salonName/address/coords must not break.
    const reg = await post(request, '/api/v1/auth/register', {
      ...OWNER_REGISTER,
      email,
      salonName: 'Legacy Salon Name',
      address: 'Legacy Address',
      latitude: 18.5204,
      longitude: 73.8567,
    });
    expect(reg.status(), await reg.text()).toBe(202);
    const body = await reg.json();
    expect(body.verificationToken).toBeTruthy();
    const { rows: preUsers } = await queryDb('SELECT id FROM users WHERE lower(email) = $1', [email]);
    expect(preUsers).toHaveLength(0);

    expect(await setKnownOtp(email, '123456')).toBeGreaterThan(0);
    const auth = await verifyOtp(request, body.verificationToken);
    const token: string = auth.token;

    // Alternate onboarding endpoint (/onboarding/salon-setup) also persists detected location
    const res = await post(request, '/api/v1/onboarding/salon-setup', {
      ...SALON_SETUP,
      openingTime: '10:00 AM',
      closingTime: '09:00 PM',
    }, token);
    expect(res.status(), await res.text()).toBe(200);
    const json = await res.json();
    expect(json.salon.latitude).toBeCloseTo(SALON_SETUP.latitude, 4);
    expect(json.salon.longitude).toBeCloseTo(SALON_SETUP.longitude, 4);
  });

  test('owner login works after registration + verification', async ({ request }) => {
    const loginRes = await post(request, '/api/v1/auth/login', {
      email: OWNER_EMAIL,
      password: OWNER_REGISTER.password,
    });
    expect(loginRes.status(), await loginRes.text()).toBe(200);
    const login = await loginRes.json();
    expect(login.token).toBeTruthy();
    expect(login.user.role).toBe('owner');
  });

  test('same email switches role: salon-app login -> customer, salon login -> owner', async ({ request }) => {
    // 1. Existing owner signs in from salon-app (OTP only, no password)
    const customerLoginRes = await post(request, '/api/v1/auth/customer-login', {
      email: OWNER_EMAIL,
    });
    expect(customerLoginRes.status(), await customerLoginRes.text()).toBe(202);
    const customerLogin = await customerLoginRes.json();
    expect(customerLogin.verificationToken).toBeTruthy();

    expect(await setKnownOtp(OWNER_EMAIL, '123456')).toBeGreaterThan(0);
    const customerAuth = await verifyOtp(request, customerLogin.verificationToken);
    expect(customerAuth.user.role).toBe('customer');
    // Salon association is preserved so switching back to owner works
    expect(customerAuth.user.salonId).toBeTruthy();

    const { rows: asCustomer } = await queryDb('SELECT role FROM users WHERE lower(email) = $1', [OWNER_EMAIL]);
    expect(asCustomer[0].role).toBe('customer');

    // 2. Same email signs in to the salon management app with password -> owner again
    const ownerLoginRes = await post(request, '/api/v1/auth/login', {
      email: OWNER_EMAIL,
      password: OWNER_REGISTER.password,
    });
    expect(ownerLoginRes.status(), await ownerLoginRes.text()).toBe(200);
    const ownerAuth = await ownerLoginRes.json();
    expect(ownerAuth.user.role).toBe('owner');
    expect(ownerAuth.user.salonId).toBeTruthy();

    const { rows: asOwner } = await queryDb('SELECT role FROM users WHERE lower(email) = $1', [OWNER_EMAIL]);
    expect(asOwner[0].role).toBe('owner');

    // Owner dashboard access works again
    const dash = await get(request, '/api/v1/dashboard', ownerAuth.token);
    expect(dash.status(), await dash.text()).toBe(200);
  });

  test('invalid login returns 401, not 500', async ({ request }) => {
    const res = await post(request, '/api/v1/auth/login', {
      email: OWNER_EMAIL,
      password: 'WrongPassword123!',
    });
    expect(res.status()).toBe(401);
    expect((await res.json()).code).toBe('INVALID_CREDENTIALS');
  });

  test('duplicate registration returns 409 EMAIL_IN_USE, not 500', async ({ request }) => {
    const res = await post(request, '/api/v1/auth/register', OWNER_REGISTER);
    expect(res.status()).toBe(409);
    expect((await res.json()).code).toBe('EMAIL_IN_USE');
  });

  test('customer registration -> OTP -> JWT (no password, no salon)', async ({ request }) => {
    const regRes = await post(request, '/api/v1/auth/customer-register', {
      fullName: 'Playwright Customer',
      email: CUSTOMER_EMAIL,
      phone: '9876543210',
    });
    expect(regRes.status(), await regRes.text()).toBe(202);
    const reg = await regRes.json();
    expect(reg.verificationToken).toBeTruthy();

    // No user row before OTP verified
    const { rows: preRows } = await queryDb('SELECT id FROM users WHERE lower(email) = $1', [CUSTOMER_EMAIL]);
    expect(preRows).toHaveLength(0);
    const { rows: pendingRows } = await queryDb('SELECT phone FROM pending_registrations WHERE lower(email) = $1', [CUSTOMER_EMAIL]);
    expect(pendingRows).toHaveLength(1);
    expect(pendingRows[0].phone).toBe('9876543210');

    // Verify OTP creates customer user (LEFT JOIN fix)
    expect(await setKnownOtp(CUSTOMER_EMAIL, '123456')).toBeGreaterThan(0);
    const auth = await verifyOtp(request, reg.verificationToken);
    expect(auth.token).toBeTruthy();
    expect(auth.user.role).toBe('customer');
    expect(auth.user.salonId).toBeUndefined();

    const { rows } = await queryDb(
      `SELECT id, role, salon_id, phone, email_verified_at FROM users WHERE lower(email) = $1`,
      [CUSTOMER_EMAIL]
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].role).toBe('customer');
    expect(rows[0].salon_id).toBeNull();
    expect(rows[0].phone).toBe('9876543210');

    // Customer /auth/me does not 500 with null salon_id
    const meRes = await get(request, '/api/v1/auth/me', auth.token);
    expect(meRes.status(), await meRes.text()).toBe(200);
  });

  test('customer OTP login works and staff login rejects customer', async ({ request }) => {
    // Request OTP via passwordless customer-login
    const loginRes = await post(request, '/api/v1/auth/customer-login', {
      email: CUSTOMER_EMAIL,
    });
    expect(loginRes.status(), await loginRes.text()).toBe(202);
    const login = await loginRes.json();
    expect(login.verificationToken).toBeTruthy();

    expect(await setKnownOtp(CUSTOMER_EMAIL, '123456')).toBeGreaterThan(0);
    const auth = await verifyOtp(request, login.verificationToken);
    expect(auth.token).toBeTruthy();

    // Staff password login should reject the customer account
    const staffLogin = await post(request, '/api/v1/auth/login', {
      email: CUSTOMER_EMAIL,
      password: 'anything',
    });
    expect(staffLogin.status()).toBe(401);
  });

  test('customer login for non-existent email returns helpful 404', async ({ request }) => {
    const res = await post(request, '/api/v1/auth/customer-login', {
      email: `${PREFIX}-missing@salonstudio.space`,
    });
    expect(res.status()).toBe(404);
    expect((await res.json()).code).toBe('CUSTOMER_NOT_FOUND');
  });

  test('onboarding rejects unauthenticated requests with 401', async ({ request }) => {
    const res = await post(request, '/api/v1/onboarding/business-setup', BUSINESS_SETUP);
    expect(res.status()).toBe(401);
  });
});
