// Validation for POST /api/v1/staff. The request is multipart/form-data, so
// every scalar arrives as a string and list fields (permissions, serviceIds,
// workingDays) arrive as JSON-encoded strings.
const ApiError = require('./ApiError');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GENDERS = ['Female', 'Male', 'Non-binary', 'Prefer not to say'];
const STAFF_TYPES = ['Full-time', 'Part-time', 'Freelancer', 'Intern'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function fail(fieldErrors) {
  throw new ApiError(400, 'Validation failed', {
    code: 'VALIDATION_ERROR',
    fieldErrors,
  });
}

function str(body, key) {
  return typeof body[key] === 'string' ? body[key].trim() : '';
}

// Parse a JSON-encoded string array of the expected item shape.
function parseList(body, key, { label, maxItems = 50, item }) {
  const raw = str(body, key);
  if (!raw) return [];
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (_err) {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length > maxItems) return null;
  const list = [];
  for (const entry of parsed) {
    const value = item(entry);
    if (value === null) return null;
    if (!list.includes(value)) list.push(value);
  }
  return list;
}

function validateCreateStaff(body = {}) {
  const fieldErrors = {};

  const name = str(body, 'name');
  if (name.length < 2 || name.length > 120) {
    fieldErrors.name = 'Enter the staff member’s full name (2–120 characters).';
  }

  const employeeCode = str(body, 'employeeCode');
  if (!employeeCode || employeeCode.length > 25) {
    fieldErrors.employeeCode = 'Enter an employee ID (up to 25 characters).';
  }

  const countryCode = str(body, 'countryCode') || '+91';
  if (!/^\+[0-9]{1,4}$/.test(countryCode)) {
    fieldErrors.countryCode = 'Enter a valid country code.';
  }

  // Phone digits only; spaces typed in the form are stripped.
  const mobile = str(body, 'mobile').replace(/[\s()-]/g, '');
  if (!/^[0-9]{4,22}$/.test(mobile)) {
    fieldErrors.mobile = 'Enter a valid mobile number.';
  }

  const email = str(body, 'email').toLowerCase();
  if (email && (email.length > 254 || !EMAIL_RE.test(email))) {
    fieldErrors.email = 'Enter a valid email address.';
  }

  const gender = str(body, 'gender');
  if (!GENDERS.includes(gender)) {
    fieldErrors.gender = 'Choose a gender.';
  }

  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const joiningDate = str(body, 'joiningDate');
  if (!DATE_RE.test(joiningDate)) {
    fieldErrors.joiningDate = 'Choose the joining date.';
  }
  const dob = str(body, 'dob');
  if (dob && !DATE_RE.test(dob)) {
    fieldErrors.dob = 'Enter a valid date of birth.';
  }

  const active = str(body, 'active');
  const isActive = active === '' ? true : active === 'true';

  const staffType = str(body, 'staffType') || 'Full-time';
  if (!STAFF_TYPES.includes(staffType)) {
    fieldErrors.staffType = 'Choose a staff type.';
  }

  const serviceIds = parseList(body, 'serviceIds', {
    label: 'services',
    item: (entry) => {
      const id = Number(entry);
      return Number.isInteger(id) && id > 0 ? id : null;
    },
  });
  if (serviceIds === null) fieldErrors.services = 'Invalid service selection.';

  const shift = str(body, 'shift');
  if (shift.length > 60) fieldErrors.shift = 'Shift name is too long.';

  const workingDays = parseList(body, 'workingDays', {
    label: 'workingDays',
    item: (entry) => (DAYS.includes(entry) ? entry : null),
  });
  if (workingDays === null) fieldErrors.workingDays = 'Invalid working days.';

  function number(body, key, { min, max, label }) {
    const raw = str(body, key);
    if (!raw) return 0;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < min || (max !== undefined && value > max)) {
      fieldErrors[key] = `Enter a valid ${label}.`;
      return 0;
    }
    return value;
  }

  const commission = number(body, 'commission', { min: 0, max: 100, label: 'service commission (0–100%)' });
  const productCommission = number(body, 'productCommission', { min: 0, max: 100, label: 'product commission (0–100%)' });
  const target = number(body, 'target', { min: 0, label: 'sales target' });
  const bonus = number(body, 'bonus', { min: 0, label: 'target bonus' });

  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  return {
    name,
    employeeCode,
    countryCode,
    mobile,
    email: email || null,
    gender,
    dob: dob || null,
    joiningDate,
    isActive,
    staffType,
    serviceIds: serviceIds || [],
    shift: shift || null,
    workingDays: workingDays || [],
    commission,
    productCommission,
    target,
    bonus,
  };
}

// PATCH: present fields are validated/updated, absent fields are untouched.
function validateUpdateStaff(body = {}) {
  const fieldErrors = {};
  const patch = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key);
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  if (has('name')) {
    patch.name = str(body, 'name');
    if (patch.name.length < 2 || patch.name.length > 120) {
      fieldErrors.name = 'Enter the staff member’s full name (2–120 characters).';
    }
  }
  if (has('employeeCode')) {
    patch.employeeCode = str(body, 'employeeCode');
    if (!patch.employeeCode || patch.employeeCode.length > 25) {
      fieldErrors.employeeCode = 'Enter an employee ID (up to 25 characters).';
    }
  }
  if (has('countryCode')) {
    patch.countryCode = str(body, 'countryCode') || '+91';
    if (!/^\+[0-9]{1,4}$/.test(patch.countryCode)) {
      fieldErrors.countryCode = 'Enter a valid country code.';
    }
  }
  if (has('mobile')) {
    patch.mobile = str(body, 'mobile').replace(/[\s()-]/g, '');
    if (!/^[0-9]{4,22}$/.test(patch.mobile)) {
      fieldErrors.mobile = 'Enter a valid mobile number.';
    }
  }
  if (has('email')) {
    patch.email = str(body, 'email').toLowerCase() || null;
    if (patch.email && (patch.email.length > 254 || !EMAIL_RE.test(patch.email))) {
      fieldErrors.email = 'Enter a valid email address.';
    }
  }
  if (has('gender')) {
    patch.gender = str(body, 'gender');
    if (!GENDERS.includes(patch.gender)) fieldErrors.gender = 'Choose a gender.';
  }
  if (has('dob')) {
    patch.dob = str(body, 'dob') || null;
    if (patch.dob && !DATE_RE.test(patch.dob)) fieldErrors.dob = 'Enter a valid date of birth.';
  }
  if (has('joiningDate')) {
    patch.joiningDate = str(body, 'joiningDate');
    if (!DATE_RE.test(patch.joiningDate)) fieldErrors.joiningDate = 'Choose the joining date.';
  }
  if (has('active')) patch.isActive = str(body, 'active') === 'true';
  if (has('staffType')) {
    patch.staffType = str(body, 'staffType') || 'Full-time';
    if (!STAFF_TYPES.includes(patch.staffType)) fieldErrors.staffType = 'Choose a staff type.';
  }
  if (has('serviceIds')) {
    const ids = parseList(body, 'serviceIds', {
      label: 'services',
      item: (entry) => {
        const value = Number(entry);
        return Number.isInteger(value) && value > 0 ? value : null;
      },
    });
    if (ids === null) fieldErrors.services = 'Invalid service selection.';
    else patch.serviceIds = ids;
  }
  if (has('shift')) {
    patch.shift = str(body, 'shift') || null;
    if (patch.shift && patch.shift.length > 60) fieldErrors.shift = 'Shift name is too long.';
  }
  if (has('workingDays')) {
    const days = parseList(body, 'workingDays', {
      label: 'workingDays',
      item: (entry) => (DAYS.includes(entry) ? entry : null),
    });
    if (days === null) fieldErrors.workingDays = 'Invalid working days.';
    else patch.workingDays = days;
  }
  for (const [key, min, max, label] of [
    ['commission', 0, 100, 'service commission (0–100%)'],
    ['productCommission', 0, 100, 'product commission (0–100%)'],
    ['target', 0, undefined, 'sales target'],
    ['bonus', 0, undefined, 'target bonus'],
  ]) {
    if (!has(key)) continue;
    const raw = str(body, key);
    const value = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(value) || value < min || (max !== undefined && value > max)) {
      fieldErrors[key] = `Enter a valid ${label}.`;
    } else {
      patch[key] = value;
    }
  }
  if (has('removeImage')) patch.removeImage = str(body, 'removeImage') === 'true';

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return patch;
}

module.exports = { validateCreateStaff, validateUpdateStaff };