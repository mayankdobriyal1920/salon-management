const { test } = require('node:test');
const assert = require('node:assert/strict');

const { validateRegister, validateLogin } = require('../../utils/validation');
const {
  validateSalonSetup,
  validateBusinessSetup,
} = require('../../utils/onboardingValidation');

function expectFieldError(fn, field) {
  assert.throws(
    fn,
    (err) => {
      assert.equal(err.code, 'VALIDATION_ERROR');
      assert.ok(err.fieldErrors[field], `expected a "${field}" field error`);
      return true;
    },
    `expected validation to fail on ${field}`,
  );
}

const salonBody = {
  salonName: 'Elite Unisex Salon',
  salonType: 'Unisex Salon',
  category: 'Hair, Beauty & Grooming',
  gstType: 'Registered (with GST)',
  country: 'India',
  state: 'Maharashtra',
  city: 'Pune',
  address: 'Shop No. 12, Kothrud, Pune',
  pincode: '411038',
  phone: '+91 98765 43210',
  email: 'Hello@Example.com',
  staff: '5 – 10',
  chairs: '4',
  workingDays: 'Mon – Sun',
  opening: '10:00 AM',
  closing: '09:00 PM',
  timezone: 'Asia/Kolkata',
};

const businessBody = {
  workingDays: ['Mon', 'Tue', 'Wed'],
  opening: '10:00',
  closing: '21:00',
  totalStaff: 8,
  serviceChairs: 4,
  washStations: 2,
  serviceRooms: 1,
  services: ['Haircut', 'Beard Trim'],
  currency: 'INR (₹)',
  invoicePrefix: 'sd',
  gstBilling: true,
  inventoryTracking: false,
};

test('register validation normalizes email and accepts a complete payload', () => {
  const result = validateRegister({
    fullName: ' Asha Mehta ',
    salonName: ' Asha Salon ',
    email: '  ASHA@Example.COM ',
    password: 'password123',
    acceptedTerms: true,
  });
  assert.equal(result.fullName, 'Asha Mehta');
  assert.equal(result.salonName, 'Asha Salon');
  assert.equal(result.email, 'asha@example.com');
  assert.equal(result.acceptedTerms, true);
});

test('register validation collects all invalid fields', () => {
  expectFieldError(
    () => validateRegister({ fullName: 'A', email: 'bad', password: 'short' }),
    'email',
  );
  expectFieldError(
    () => validateRegister({ fullName: 'A', email: 'bad', password: 'short' }),
    'terms',
  );
});

test('login validation requires an email and password', () => {
  expectFieldError(() => validateLogin({ email: 'nope', password: '' }), 'email');
  expectFieldError(
    () => validateLogin({ email: 'a@example.com', password: '' }),
    'password',
  );
  assert.deepEqual(validateLogin({ email: ' A@B.COM ', password: 'x' }), {
    email: 'a@b.com',
    password: 'x',
  });
});

test('salon setup validation converts 12-hour times and normalizes email', () => {
  const result = validateSalonSetup(salonBody, 'salon');
  assert.equal(result.openingTime, '10:00');
  assert.equal(result.closingTime, '21:00');
  assert.equal(result.email, 'hello@example.com');
  assert.equal(result.timezone, 'Asia/Kolkata');
});

test('salon setup validation accepts typographic apostrophes and the step-1 keys', () => {
  const result = validateSalonSetup(
    {
      ...salonBody,
      salonType: 'Men’s Salon',
      opening: undefined,
      closing: undefined,
      openingTime: '08:00 AM',
      closingTime: '06:00 PM',
    },
    'salon-setup',
  );
  assert.equal(result.salonType, "Men's Salon");
  assert.equal(result.openingTime, '08:00');
  assert.equal(result.closingTime, '18:00');
});

test('salon setup validation rejects bad pincode, times and salon type', () => {
  expectFieldError(
    () => validateSalonSetup({ ...salonBody, pincode: '12' }),
    'pincode',
  );
  expectFieldError(
    () => validateSalonSetup({ ...salonBody, closing: '09:00 AM' }),
    'closingTime',
  );
  expectFieldError(
    () => validateSalonSetup({ ...salonBody, salonType: 'Unknown' }),
    'salonType',
  );
});

test('business setup validation normalizes days, currency and prefix', () => {
  const result = validateBusinessSetup(businessBody);
  assert.deepEqual(result.workingDays, ['Mon', 'Tue', 'Wed']);
  assert.equal(result.currency, 'INR');
  assert.equal(result.invoicePrefix, 'SD');
  assert.deepEqual(result.services, [
    { name: 'Haircut', price: 0 },
    { name: 'Beard Trim', price: 0 },
  ]);
});

test('business setup validation rejects invalid days, hours, counts and flags', () => {
  expectFieldError(
    () => validateBusinessSetup({ ...businessBody, workingDays: ['Funday'] }),
    'workingDays',
  );
  expectFieldError(
    () => validateBusinessSetup({ ...businessBody, closing: '09:00' }),
    'closing',
  );
  expectFieldError(
    () => validateBusinessSetup({ ...businessBody, totalStaff: 0 }),
    'totalStaff',
  );
  expectFieldError(
    () => validateBusinessSetup({ ...businessBody, invoicePrefix: '!!' }),
    'invoicePrefix',
  );
  expectFieldError(
    () => validateBusinessSetup({ ...businessBody, gstBilling: 'yes' }),
    'gstBilling',
  );
});
