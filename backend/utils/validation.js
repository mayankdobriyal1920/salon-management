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

  if (fullName.length < 2 || fullName.length > 120) {
    fieldErrors.fullName = 'Enter your full name (2–120 characters).';
  }
  if (salonName.length < 2 || salonName.length > 200) {
    fieldErrors.salonName = 'Enter your salon name (2–200 characters).';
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
  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  return { fullName, salonName, email, password, acceptedTerms };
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

  return { email, password };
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

module.exports = { validateRegister, validateLogin, validateSubscribe };
