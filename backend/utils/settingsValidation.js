// Validation for /api/v1/settings (multipart/form-data).
const ApiError = require('./ApiError');
const {
  normalizeDays,
  parseBusinessTime,
  normalizeCurrency,
} = require('./onboardingValidation');

const SALON_TYPES = new Set(["Unisex Salon", "Men's Salon", "Women's Salon", "Spa"]);
const CATEGORIES = new Set(['Hair, Beauty & Grooming', 'Hair', 'Beauty', 'Spa']);
const GST_TYPES = new Set(['Registered (with GST)', 'Unregistered']);
const TAX_RATES = new Set(['0% GST', '5% GST', '12% GST', '18% GST', '28% GST']);
const TIMEZONE_RE = /^[A-Za-z0-9_+/-]{3,64}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function str(body, key) {
  return typeof body[key] === 'string' ? body[key].trim() : '';
}

function has(body, key) {
  return Object.prototype.hasOwnProperty.call(body, key);
}

function fieldError(errors, key, message) {
  errors[key] = message;
}

function fail(errors) {
  if (Object.keys(errors).length) {
    throw new ApiError(400, 'Validation failed', {
      code: 'VALIDATION_ERROR',
      fieldErrors: errors,
    });
  }
}

function validateProfile(body = {}) {
  const errors = {};
  const patch = {};

  if (has(body, 'name')) {
    patch.name = str(body, 'name');
    if (patch.name.length < 2 || patch.name.length > 200) {
      fieldError(errors, 'name', 'Salon name must be 2–200 characters.');
    }
  }
  if (has(body, 'salonType')) {
    patch.salonType = str(body, 'salonType') || null;
    if (patch.salonType && !SALON_TYPES.has(patch.salonType)) {
      fieldError(errors, 'salonType', 'Choose a valid salon type.');
    }
  }
  if (has(body, 'category')) {
    patch.category = str(body, 'category') || null;
    if (patch.category && !CATEGORIES.has(patch.category)) {
      fieldError(errors, 'category', 'Choose a valid business category.');
    }
  }
  if (has(body, 'gstType')) {
    patch.gstType = str(body, 'gstType') || null;
    if (patch.gstType && !GST_TYPES.has(patch.gstType)) {
      fieldError(errors, 'gstType', 'Choose a valid GST type.');
    }
  }
  if (has(body, 'gstin')) {
    patch.gstin = str(body, 'gstin').toUpperCase() || null;
    if (patch.gstin && patch.gstin.length > 20) {
      fieldError(errors, 'gstin', 'GSTIN must be 20 characters or fewer.');
    }
  }
  if (has(body, 'country')) {
    patch.country = str(body, 'country') || null;
    if (patch.country && patch.country.length > 120) {
      fieldError(errors, 'country', 'Country must be 120 characters or fewer.');
    }
  }
  if (has(body, 'state')) {
    patch.state = str(body, 'state') || null;
    if (patch.state && patch.state.length > 120) {
      fieldError(errors, 'state', 'State must be 120 characters or fewer.');
    }
  }
  if (has(body, 'city')) {
    patch.city = str(body, 'city') || null;
    if (patch.city && patch.city.length > 120) {
      fieldError(errors, 'city', 'City must be 120 characters or fewer.');
    }
  }
  if (has(body, 'address')) {
    patch.address = str(body, 'address') || null;
    if (patch.address && patch.address.length > 500) {
      fieldError(errors, 'address', 'Address must be 500 characters or fewer.');
    }
  }
  if (has(body, 'pincode')) {
    patch.pincode = str(body, 'pincode') || null;
    if (patch.pincode && !/^[A-Za-z0-9][A-Za-z0-9 -]{2,11}$/.test(patch.pincode)) {
      fieldError(errors, 'pincode', 'Enter a valid pincode.');
    }
  }
  if (has(body, 'phone')) {
    patch.phone = str(body, 'phone') || null;
    const digits = (patch.phone || '').replace(/\D/g, '');
    if (patch.phone && (!/^\+?[0-9() -]+$/.test(patch.phone) || digits.length < 7 || digits.length > 15)) {
      fieldError(errors, 'phone', 'Enter a valid phone number.');
    }
  }
  if (has(body, 'email')) {
    patch.email = str(body, 'email').toLowerCase() || null;
    if (patch.email && (!EMAIL_RE.test(patch.email) || patch.email.length > 254)) {
      fieldError(errors, 'email', 'Enter a valid business email.');
    }
  }
  if (has(body, 'timezone')) {
    patch.timezone = str(body, 'timezone') || 'Asia/Kolkata';
    if (!TIMEZONE_RE.test(patch.timezone)) {
      fieldError(errors, 'timezone', 'Enter a valid timezone.');
    }
  }
  if (has(body, 'latitude') || has(body, 'longitude')) {
    patch.latitude = body.latitude ? Number(body.latitude) : null;
    patch.longitude = body.longitude ? Number(body.longitude) : null;
    if (patch.latitude !== null && (patch.latitude < -90 || patch.latitude > 90)) {
      fieldError(errors, 'latitude', 'Latitude must be between -90 and 90.');
    }
    if (patch.longitude !== null && (patch.longitude < -180 || patch.longitude > 180)) {
      fieldError(errors, 'longitude', 'Longitude must be between -180 and 180.');
    }
  }
  if (has(body, 'removeLogo')) {
    patch.removeLogo = str(body, 'removeLogo') === 'true';
  }
  fail(errors);
  return patch;
}

function validateBusiness(body = {}) {
  const errors = {};
  const patch = {};

  if (has(body, 'workingDays')) {
    let raw = body.workingDays;
    // Multipart fields arrive as a JSON array string such as '["Mon","Tue"]'.
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch (_err) { raw = null; }
    }
    const days = normalizeDays(raw);
    if (!days) fieldError(errors, 'workingDays', 'Select at least one valid working day.');
    else patch.workingDays = days;
  }
  if (has(body, 'openingTime')) {
    patch.openingTime = parseBusinessTime(body.openingTime);
    if (!patch.openingTime) fieldError(errors, 'openingTime', 'Enter a valid opening time (HH:MM).');
  }
  if (has(body, 'closingTime')) {
    patch.closingTime = parseBusinessTime(body.closingTime);
    if (!patch.closingTime) fieldError(errors, 'closingTime', 'Enter a valid closing time (HH:MM).');
  }
  if (patch.openingTime && patch.closingTime && patch.closingTime <= patch.openingTime) {
    fieldError(errors, 'closingTime', 'Closing time must be after opening time.');
  }
  for (const key of ['totalStaff', 'serviceChairs', 'washStations', 'serviceRooms']) {
    if (!has(body, key)) continue;
    const value = Number(body[key]);
    if (!Number.isInteger(value) || value < 0 || value > 10000) {
      fieldError(errors, key, 'Enter a whole number between 0 and 10000.');
    } else {
      patch[key] = value;
    }
  }
  if (has(body, 'currency')) {
    patch.currency = normalizeCurrency(body.currency);
    if (!patch.currency) fieldError(errors, 'currency', 'Choose a valid currency.');
  }
  if (has(body, 'invoicePrefix')) {
    patch.invoicePrefix = str(body, 'invoicePrefix').toUpperCase();
    if (!/^[A-Z0-9]{1,10}$/.test(patch.invoicePrefix)) {
      fieldError(errors, 'invoicePrefix', 'Prefix must be 1–10 letters or digits.');
    }
  }
  for (const key of ['gstBilling', 'inventoryTracking']) {
    if (!has(body, key)) continue;
    if (!['true', 'false', true, false].includes(body[key])) {
      fieldError(errors, key, 'Must be true or false.');
    } else {
      patch[key] = body[key] === true || body[key] === 'true';
    }
  }
  fail(errors);
  return patch;
}

const PREFERENCE_BOOLS = [
  'emailAppointmentReminders', 'smsAppointmentReminders', 'emailOtpDelivery',
  'lowStockAlerts', 'expiryAlerts', 'paymentReminders', 'marketingEmails',
];

function validatePreferences(body = {}) {
  const errors = {};
  const patch = {};
  for (const key of PREFERENCE_BOOLS) {
    if (!has(body, key)) continue;
    if (!['true', 'false', true, false].includes(body[key])) {
      fieldError(errors, key, 'Must be true or false.');
    } else {
      patch[key] = body[key] === true || body[key] === 'true';
    }
  }
  if (has(body, 'defaultTaxRate')) {
    patch.defaultTaxRate = str(body, 'defaultTaxRate');
    if (!TAX_RATES.has(patch.defaultTaxRate)) {
      fieldError(errors, 'defaultTaxRate', 'Choose a valid tax rate.');
    }
  }
  if (has(body, 'invoiceTerms')) {
    patch.invoiceTerms = str(body, 'invoiceTerms') || null;
    if ((patch.invoiceTerms || '').length > 500) {
      fieldError(errors, 'invoiceTerms', 'Invoice terms must be 500 characters or fewer.');
    }
  }
  if (has(body, 'receiptFooter')) {
    patch.receiptFooter = str(body, 'receiptFooter') || null;
    if ((patch.receiptFooter || '').length > 300) {
      fieldError(errors, 'receiptFooter', 'Receipt footer must be 300 characters or fewer.');
    }
  }
  fail(errors);
  return patch;
}

function validateChangePassword(body = {}) {
  const errors = {};
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  if (!currentPassword) fieldError(errors, 'currentPassword', 'Enter your current password.');
  if (newPassword.length < 8 || newPassword.length > 128) {
    fieldError(errors, 'newPassword', 'New password must be 8–128 characters.');
  }
  fail(errors);
  return { currentPassword, newPassword };
}

module.exports = {
  validateProfile,
  validateBusiness,
  validatePreferences,
  validateChangePassword,
};