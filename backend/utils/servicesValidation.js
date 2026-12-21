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

  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  return {
    name,
    price,
    durationMinutes,
    description: description || null,
    isActive,
  };
}

module.exports = { validateCreateService };