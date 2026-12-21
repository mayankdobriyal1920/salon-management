// Validation for POST/PATCH /api/v1/bundles. The request is multipart/form-data,
// so every field arrives as a string; `serviceIds` is a JSON array of ids.
const { fail } = require('./servicesValidation');

function str(body, key) {
  return typeof body[key] === 'string' ? body[key].trim() : '';
}

function has(body, key) {
  return Object.prototype.hasOwnProperty.call(body, key);
}

/**
 * Parse the `serviceIds` multipart field — a JSON array such as [3,7,"9"].
 * Returns de-duplicated positive integers, or null when the field is absent
 * (PATCH: leave unchanged) or invalid (error pushed into `fieldErrors`).
 */
function parseServiceIds(body, fieldErrors) {
  if (!has(body, 'serviceIds')) return null;

  const raw = str(body, 'serviceIds');
  let parsed = null;
  try {
    parsed = raw ? JSON.parse(raw) : [];
  } catch (_err) {
    parsed = null;
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    fieldErrors.serviceIds = 'Select at least one service for the bundle.';
    return null;
  }

  const ids = [];
  for (const value of parsed) {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) {
      fieldErrors.serviceIds = 'Select at least one service for the bundle.';
      return null;
    }
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** Validate a new bundle; name, price and at least one service are required. */
function validateCreateBundle(body = {}) {
  const fieldErrors = {};

  const name = str(body, 'name');
  if (name.length < 1 || name.length > 120) {
    fieldErrors.name = 'Enter the bundle name (1–120 characters).';
  }

  const rawPrice = str(body, 'price');
  const price = Number(rawPrice);
  if (!rawPrice || !Number.isFinite(price) || price < 0) {
    fieldErrors.price = 'Enter a valid price (0 or more).';
  }

  const description = str(body, 'description');
  if (description.length > 250) {
    fieldErrors.description = 'Description must be 250 characters or fewer.';
  }

  const serviceIds = parseServiceIds(body, fieldErrors) ?? [];

  const active = str(body, 'active');
  const isActive = active === '' ? true : active === 'true';

  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  return { name, price, description: description || null, serviceIds, isActive };
}

/** Validate a partial update; absent fields are left untouched. */
function validateUpdateBundle(body = {}) {
  const fieldErrors = {};
  const patch = {};

  if (has(body, 'name')) {
    patch.name = str(body, 'name');
    if (patch.name.length < 1 || patch.name.length > 120) {
      fieldErrors.name = 'Enter the bundle name (1–120 characters).';
    }
  }

  if (has(body, 'price')) {
    const raw = str(body, 'price');
    patch.price = Number(raw);
    if (!raw || !Number.isFinite(patch.price) || patch.price < 0) {
      fieldErrors.price = 'Enter a valid price (0 or more).';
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
  if (has(body, 'serviceIds')) {
    // Replaces the whole service list; must contain at least one service.
    const serviceIds = parseServiceIds(body, fieldErrors);
    if (serviceIds !== null) patch.serviceIds = serviceIds;
  }

  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  return patch;
}

module.exports = { validateCreateBundle, validateUpdateBundle };