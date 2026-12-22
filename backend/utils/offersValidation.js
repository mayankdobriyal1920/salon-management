// Validation for POST/PATCH /api/v1/offers. The request is multipart/form-data,
// so every field arrives as a string; booleans are 'true'/'false'.
const { fail } = require('./servicesValidation');

const OFFER_TYPES = ['Discount', 'Combo', 'Seasonal', 'Festive', 'New Customer', 'Loyalty'];
const CATEGORIES = ['Hair', 'Skin', 'Nails', 'Grooming', 'Bridal'];
const BENEFIT_TYPES = ['percentage', 'flat', 'combo', 'buy-get'];
const AUDIENCES = ['all', 'new', 'existing'];
const STATUSES = ['active', 'draft'];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function str(body, key) {
  return typeof body[key] === 'string' ? body[key].trim() : '';
}

function has(body, key) {
  return Object.prototype.hasOwnProperty.call(body, key);
}

function bool(body, key, fallback) {
  if (!has(body, key)) return fallback;
  return str(body, key) === 'true';
}

/** YYYY-MM-DD string, or null when invalid/absent (error recorded). */
function dateField(fieldErrors, key, raw, label) {
  if (!DATE_RE.test(raw)) {
    fieldErrors[key] = `Choose a valid ${label}.`;
    return null;
  }
  return raw;
}

/** Benefit value: > 0; percentages are capped at 100. */
function benefitValue(fieldErrors, raw, benefitType) {
  const value = Number(raw);
  if (!raw || !Number.isFinite(value) || value <= 0) {
    fieldErrors.benefitValue = 'Enter a benefit value greater than zero.';
    return 0;
  }
  if (benefitType === 'percentage' && value > 100) {
    fieldErrors.benefitValue = 'Percentage discount cannot exceed 100%.';
  }
  return value;
}

/** NULL = no limit; otherwise a positive integer. Absent/'' → null. */
function redemptionLimit(fieldErrors, raw) {
  if (raw === '' || raw === 'unlimited') return null;
  const limit = Number(raw);
  if (!Number.isInteger(limit) || limit <= 0) {
    fieldErrors.redemptionLimit = 'Choose a redemption limit or "No limit".';
    return null;
  }
  return limit;
}

function perCustomerLimit(fieldErrors, raw) {
  if (raw === '') return 1;
  const limit = Number(raw);
  if (!Number.isInteger(limit) || limit < 1 || limit > 99) {
    fieldErrors.perCustomerLimit = 'Limit per customer must be between 1 and 99.';
    return 1;
  }
  return limit;
}

/** Shared field validation for create + update. */
function checkFields(fieldErrors, body, patch, { requireAll }) {
  if (requireAll || has(body, 'name')) {
    patch.name = str(body, 'name');
    if (patch.name.length < 1 || patch.name.length > 85) {
      fieldErrors.name = 'Enter the offer name (1–85 characters).';
    }
  }
  if (requireAll || has(body, 'offerCode')) {
    patch.offerCode = str(body, 'offerCode').toUpperCase();
    if (patch.offerCode.length < 1 || patch.offerCode.length > 24) {
      fieldErrors.offerCode = 'Enter the offer code (1–24 characters).';
    }
  }
  if (requireAll || has(body, 'offerType')) {
    patch.offerType = str(body, 'offerType');
    if (!OFFER_TYPES.includes(patch.offerType)) {
      fieldErrors.offerType = 'Choose an offer type.';
    }
  }
  if (requireAll || has(body, 'serviceCategory')) {
    patch.serviceCategory = str(body, 'serviceCategory') || 'Hair';
    if (!CATEGORIES.includes(patch.serviceCategory)) {
      fieldErrors.serviceCategory = 'Choose a service category.';
    }
  }
  if (requireAll || has(body, 'description')) {
    patch.description = str(body, 'description');
    if (patch.description.length > 200) {
      fieldErrors.description = 'Description must be 200 characters or fewer.';
    }
  }
  if (requireAll || has(body, 'benefitType')) {
    patch.benefitType = str(body, 'benefitType') || 'percentage';
    if (!BENEFIT_TYPES.includes(patch.benefitType)) {
      fieldErrors.benefitType = 'Choose a benefit type.';
    }
  }
  if (requireAll || has(body, 'benefitValue')) {
    patch.benefitValue = benefitValue(
      fieldErrors,
      str(body, 'benefitValue'),
      patch.benefitType ?? str(body, 'benefitType'),
    );
  }
  if (requireAll || has(body, 'startDate')) {
    patch.startDate = dateField(fieldErrors, 'startDate', str(body, 'startDate'), 'start date');
  }
  if (requireAll || has(body, 'endDate')) {
    patch.endDate = dateField(fieldErrors, 'endDate', str(body, 'endDate'), 'end date');
  }
  if (
    patch.startDate && patch.endDate && patch.endDate < patch.startDate
  ) {
    fieldErrors.endDate = 'Choose an end date on or after the start date.';
  }
  if (requireAll || has(body, 'redemptionLimit')) {
    patch.redemptionLimit = redemptionLimit(fieldErrors, str(body, 'redemptionLimit'));
  }
  if (requireAll || has(body, 'perCustomerLimit')) {
    patch.perCustomerLimit = perCustomerLimit(fieldErrors, str(body, 'perCustomerLimit'));
  }
  if (requireAll || has(body, 'audience')) {
    patch.audience = str(body, 'audience') || 'all';
    if (!AUDIENCES.includes(patch.audience)) {
      fieldErrors.audience = 'Choose the customer eligibility.';
    }
  }
  if (requireAll || has(body, 'status')) {
    patch.status = str(body, 'status') || 'active';
    if (!STATUSES.includes(patch.status)) fieldErrors.status = 'Invalid status.';
  }

  // Boolean display/targeting switches.
  if (requireAll || has(body, 'applyToAllServices')) {
    patch.applyToAllServices = bool(body, 'applyToAllServices', true);
  }
  if (requireAll || has(body, 'showOnlineBooking')) {
    patch.showOnlineBooking = bool(body, 'showOnlineBooking', true);
  }
  if (requireAll || has(body, 'showPosBilling')) {
    patch.showPosBilling = bool(body, 'showPosBilling', true);
  }
  if (requireAll || has(body, 'scheduleForLater')) {
    patch.scheduleForLater = bool(body, 'scheduleForLater', false);
  }
}

/** Validate a new offer. */
function validateCreateOffer(body = {}) {
  const fieldErrors = {};
  const patch = {};
  checkFields(fieldErrors, body, patch, { requireAll: true });

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return {
    ...patch,
    description: patch.description || null,
  };
}

/** Validate a partial update; absent fields are left untouched. */
function validateUpdateOffer(body = {}) {
  const fieldErrors = {};
  const patch = {};
  checkFields(fieldErrors, body, patch, { requireAll: false });

  if (has(body, 'removeImage')) {
    patch.removeImage = str(body, 'removeImage') === 'true';
  }

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return patch;
}

module.exports = {
  validateCreateOffer,
  validateUpdateOffer,
  OFFER_TYPES,
  CATEGORIES,
  BENEFIT_TYPES,
  AUDIENCES,
  STATUSES,
};