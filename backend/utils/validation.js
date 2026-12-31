const ApiError = require('./ApiError');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fail(fieldErrors) {
  throw new ApiError(400, 'Validation failed', {
    code: 'VALIDATION_ERROR',
    fieldErrors,
  });
}

function validateRegister(body = {}) {
  const fieldErrors = {};
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const salonName =
    typeof body.salonName === 'string' ? body.salonName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const acceptedTerms = body.acceptedTerms === true;
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  const city = typeof body.city === 'string' ? body.city.trim() : '';
  const state = typeof body.state === 'string' ? body.state.trim() : '';
  const pincode = typeof body.pincode === 'string' ? body.pincode.trim() : '';
  const latitude =
    typeof body.latitude === 'number' ? body.latitude : body.latitude ? Number(body.latitude) : null;
  const longitude =
    typeof body.longitude === 'number' ? body.longitude : body.longitude ? Number(body.longitude) : null;

  if (fullName.length < 2 || fullName.length > 120) {
    fieldErrors.fullName = 'Enter your full name (2–120 characters).';
  }
  // Salon name is set later during onboarding; old clients may still send it.
  if (salonName && (salonName.length < 2 || salonName.length > 200)) {
    fieldErrors.salonName = 'Salon name must be 2–200 characters.';
  }
  if (!email) {
    fieldErrors.email = 'Email address is required.';
  } else if (email.length > 254 || !EMAIL_RE.test(email)) {
    fieldErrors.email = 'Enter a valid email address.';
  }
  if (password.length < 8 || password.length > 128) {
    fieldErrors.password = 'Password must be between 8 and 128 characters.';
  }
  if (!acceptedTerms) {
    fieldErrors.terms = 'Please accept the terms to continue.';
  }
  if (address && address.length > 500) {
    fieldErrors.address = 'Address is too long.';
  }
  if (city && city.length > 100) {
    fieldErrors.city = 'City is too long.';
  }
  if (state && state.length > 100) {
    fieldErrors.state = 'State is too long.';
  }
  if (pincode && pincode.length > 20) {
    fieldErrors.pincode = 'Pincode is too long.';
  }
  if (latitude !== null && (latitude < -90 || latitude > 90)) {
    fieldErrors.latitude = 'Latitude must be between -90 and 90.';
  }
  if (longitude !== null && (longitude < -180 || longitude > 180)) {
    fieldErrors.longitude = 'Longitude must be between -180 and 180.';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  return {
    fullName,
    salonName,
    email,
    password,
    acceptedTerms,
    address,
    city,
    state,
    pincode,
    latitude,
    longitude,
  };
}

const APP_ROLES = new Set(['customer', 'owner']);

/** Extract the app context role from a login/verify payload, if provided.
 *  This is a hint for token claims only — never written to the database. */
function appRoleOf(body = {}) {
  return typeof body.role === 'string' && APP_ROLES.has(body.role.trim().toLowerCase())
    ? body.role.trim().toLowerCase()
    : null;
}

function validateLogin(body = {}) {
  const fieldErrors = {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    fieldErrors.email = 'Enter a valid email address.';
  }
  if (!password) {
    fieldErrors.password = 'Password is required.';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  return { email, password, role: appRoleOf(body) };
}

/** Password-free customer login: email + role='customer' from salon-app. */
function validateCustomerLogin(body = {}) {
  const fieldErrors = {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    fieldErrors.email = 'Enter a valid email address.';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { email, role: appRoleOf(body) || 'customer' };
}

/** Customer sign-up from salon-app: fullName, 10-digit phone, email. */
function validateCustomerRegister(body = {}) {
  const fieldErrors = {};
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.replace(/[\s().-]/g, '') : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

  if (fullName.length < 1 || fullName.length > 120) {
    fieldErrors.fullName = 'Enter your full name.';
  }
  if (!/^\d{10}$/.test(phone)) {
    fieldErrors.phone = 'Enter a valid 10-digit mobile number.';
  }
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    fieldErrors.email = 'Enter a valid email address.';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { fullName, phone, email, role: appRoleOf(body) || 'customer' };
}

function validateSubscribe(body = {}) {
  const fieldErrors = {};
  const planCode =
    typeof body.planCode === 'string' ? body.planCode.trim().toLowerCase() : '';

  if (!planCode) {
    fieldErrors.planCode = 'Choose a plan.';
  } else if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(planCode)) {
    fieldErrors.planCode = 'Enter a valid plan code.';
  }

  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  return { planCode };
}

module.exports = {
  validateRegister,
  validateLogin,
  validateCustomerLogin,
  validateCustomerRegister,
  appRoleOf,
  validateSubscribe,
};
