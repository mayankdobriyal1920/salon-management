// Validation for POST /api/v1/services. The request is multipart/form-data,
// so every field arrives as a string.
const ApiError = require('./ApiError');

function fail(fieldErrors) {
  throw new ApiError(400, 'Validation failed', {
    code: 'VALIDATION_ERROR',
    fieldErrors,
  });
}

function str(body, key) {
  return typeof body[key] === 'string' ? body[key].trim() : '';
}

// Categories that can carry a service-specific price; anything else falls
// back to the service's base price.
const CATEGORY_PRICE_KEYS = ['women', 'men', 'child'];

/**
 * Parse the `categoryPrices` multipart field — a JSON object such as
 * {"women":699,"men":499}. Keeps only known keys with valid, non-negative
 * numeric prices; blank/absent categories are dropped so the base price is
 * used for them.
 *
 * Returns null when the field is absent (PATCH: leave unchanged) or invalid
 * (an error is pushed into `fieldErrors`).
 */
function parseCategoryPrices(body, fieldErrors) {
  if (!has(body, 'categoryPrices')) return null;

  const raw = str(body, 'categoryPrices');
  let parsed = null;
  try {
    parsed = raw ? JSON.parse(raw) : {};
  } catch (_err) {
    parsed = null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    fieldErrors.categoryPrices = 'Enter valid category prices.';
    return null;
  }

  const result = {};
  for (const key of CATEGORY_PRICE_KEYS) {
    const value = parsed[key];
    if (value === undefined || value === null || value === '') continue;
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) {
      fieldErrors.categoryPrices = 'Enter valid category prices (0 or more).';
      return null;
    }
    result[key] = num;
  }
  return result;
}

function validateCreateService(body = {}) {
  const fieldErrors = {};

  const name = str(body, 'name');
  if (name.length < 1 || name.length > 120) {
    fieldErrors.name = 'Enter the service name (1–120 characters).';
  }

  const rawPrice = str(body, 'price');
  const price = Number(rawPrice);
  if (!rawPrice || !Number.isFinite(price) || price < 0) {
    fieldErrors.price = 'Enter a valid price (0 or more).';
  }

  const durationMinutes = Number(str(body, 'durationMinutes'));
  if (
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 1 ||
    durationMinutes > 1440
  ) {
    fieldErrors.durationMinutes = 'Enter a duration between 1 and 1440 minutes.';
  }

  const description = str(body, 'description');
  if (description.length > 250) {
    fieldErrors.description = 'Description must be 250 characters or fewer.';
  }

  const active = str(body, 'active');
  const isActive = active === '' ? true : active === 'true';

  // Optional Women/Men/Child prices; {} when the field is absent.
  const categoryPrices = parseCategoryPrices(body, fieldErrors) ?? {};

  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  return {
    name,
    price,
    durationMinutes,
    description: description || null,
    isActive,
    categoryPrices,
  };
}

function has(body, key) {
  return Object.prototype.hasOwnProperty.call(body, key);
}

/** Validate a partial update; absent fields are left untouched. */
function validateUpdateService(body = {}) {
  const fieldErrors = {};
  const patch = {};

  if (has(body, 'name')) {
    patch.name = str(body, 'name');
    if (patch.name.length < 1 || patch.name.length > 120) {
      fieldErrors.name = 'Enter the service name (1–120 characters).';
    }
  }

  if (has(body, 'price')) {
    const raw = str(body, 'price');
    patch.price = Number(raw);
    if (!raw || !Number.isFinite(patch.price) || patch.price < 0) {
      fieldErrors.price = 'Enter a valid price (0 or more).';
    }
  }

  if (has(body, 'durationMinutes')) {
    patch.durationMinutes = Number(str(body, 'durationMinutes'));
    if (
      !Number.isInteger(patch.durationMinutes) ||
      patch.durationMinutes < 1 ||
      patch.durationMinutes > 1440
    ) {
      fieldErrors.durationMinutes =
        'Enter a duration between 1 and 1440 minutes.';
    }
  }

  if (has(body, 'description')) {
    patch.description = str(body, 'description') || null;
    if ((patch.description || '').length > 250) {
      fieldErrors.description = 'Description must be 250 characters or fewer.';
    }
  }

  if (has(body, 'active')) {
    patch.isActive = str(body, 'active') === 'true';
  }
  if (has(body, 'removeImage')) {
    patch.removeImage = str(body, 'removeImage') === 'true';
  }
  if (has(body, 'categoryPrices')) {
    // {} clears every category price; absent leaves the column untouched.
    const categoryPrices = parseCategoryPrices(body, fieldErrors);
    if (categoryPrices !== null) patch.categoryPrices = categoryPrices;
  }

  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  return patch;
}

module.exports = {
  validateCreateService,
  validateUpdateService,
  CATEGORY_PRICE_KEYS,
  fail,
};