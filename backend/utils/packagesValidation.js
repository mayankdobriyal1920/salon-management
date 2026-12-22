// Validation for POST/PATCH /api/v1/packages. The request is multipart/form-data,
// so every field arrives as a string; `items` is a JSON array such as
// [{"serviceId":3,"sessions":2}].
const { fail } = require('./servicesValidation');

const CATEGORIES = ['Hair', 'Skin', 'Nails', 'Grooming', 'Bridal'];
const STATUSES = ['active', 'draft', 'inactive'];

function str(body, key) {
  return typeof body[key] === 'string' ? body[key].trim() : '';
}

function has(body, key) {
  return Object.prototype.hasOwnProperty.call(body, key);
}

/**
 * Parse the `items` multipart field — a JSON array of
 * { serviceId, sessions }. Returns de-duplicated entries (one row per
 * service), or null when the field is absent (PATCH: leave unchanged).
 */
function parseItems(body, fieldErrors) {
  if (!has(body, 'items')) return null;

  const raw = str(body, 'items');
  let parsed = null;
  try {
    parsed = raw ? JSON.parse(raw) : [];
  } catch (_err) {
    parsed = null;
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    fieldErrors.items = 'Select at least one service for the package.';
    return null;
  }

  const items = [];
  for (const entry of parsed) {
    const serviceId = Number(entry?.serviceId);
    const sessions = entry?.sessions === undefined ? 1 : Number(entry.sessions);
    if (!Number.isInteger(serviceId) || serviceId <= 0) {
      fieldErrors.items = 'Select at least one service for the package.';
      return null;
    }
    if (!Number.isInteger(sessions) || sessions < 1 || sessions > 99) {
      fieldErrors.items = 'Sessions must be between 1 and 99.';
      return null;
    }
    if (!items.some((item) => item.serviceId === serviceId)) {
      items.push({ serviceId, sessions });
    }
  }
  return items;
}

function validateName(fieldErrors, name) {
  if (name.length < 1 || name.length > 120) {
    fieldErrors.name = 'Enter the package name (1–120 characters).';
  }
}

function validateCode(fieldErrors, code) {
  if (code.length < 1 || code.length > 24) {
    fieldErrors.packageCode = 'Enter the package code (1–24 characters).';
  }
}

function validateDescription(fieldErrors, description) {
  if (description.length > 250) {
    fieldErrors.description = 'Description must be 250 characters or fewer.';
  }
}

function validatePrice(fieldErrors, raw) {
  const price = Number(raw);
  if (!raw || !Number.isFinite(price) || price < 0) {
    fieldErrors.price = 'Enter a valid price (0 or more).';
    return 0;
  }
  return price;
}

function validateValidity(fieldErrors, raw) {
  if (raw === '') return 3; // sensible default when the field is absent
  const months = Number(raw);
  if (!Number.isInteger(months) || months < 1 || months > 99) {
    fieldErrors.validityMonths = 'Validity must be between 1 and 99 months.';
    return 3;
  }
  return months;
}

/** Validate a new package. */
function validateCreatePackage(body = {}) {
  const fieldErrors = {};

  const name = str(body, 'name');
  validateName(fieldErrors, name);

  const packageCode = str(body, 'packageCode');
  validateCode(fieldErrors, packageCode);

  const category = str(body, 'category') || 'Hair';
  if (!CATEGORIES.includes(category)) {
    fieldErrors.category = 'Choose a category.';
  }

  const description = str(body, 'description');
  validateDescription(fieldErrors, description);

  const price = validatePrice(fieldErrors, str(body, 'price'));
  const validityMonths = validateValidity(fieldErrors, str(body, 'validityMonths'));

  const status = str(body, 'status') || 'active';
  if (!STATUSES.includes(status)) fieldErrors.status = 'Invalid status.';

  const items = parseItems(body, fieldErrors) ?? [];

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return {
    name,
    packageCode,
    category,
    description: description || null,
    price,
    validityMonths,
    status,
    items,
  };
}

/** Validate a partial update; absent fields are left untouched. */
function validateUpdatePackage(body = {}) {
  const fieldErrors = {};
  const patch = {};

  if (has(body, 'name')) {
    patch.name = str(body, 'name');
    validateName(fieldErrors, patch.name);
  }
  if (has(body, 'packageCode')) {
    patch.packageCode = str(body, 'packageCode');
    validateCode(fieldErrors, patch.packageCode);
  }
  if (has(body, 'category')) {
    patch.category = str(body, 'category');
    if (!CATEGORIES.includes(patch.category)) fieldErrors.category = 'Choose a category.';
  }
  if (has(body, 'description')) {
    patch.description = str(body, 'description') || null;
    validateDescription(fieldErrors, patch.description || '');
  }
  if (has(body, 'price')) {
    patch.price = validatePrice(fieldErrors, str(body, 'price'));
  }
  if (has(body, 'validityMonths')) {
    patch.validityMonths = validateValidity(fieldErrors, str(body, 'validityMonths'));
  }
  if (has(body, 'status')) {
    patch.status = str(body, 'status');
    if (!STATUSES.includes(patch.status)) fieldErrors.status = 'Invalid status.';
  }
  if (has(body, 'removeImage')) {
    patch.removeImage = str(body, 'removeImage') === 'true';
  }
  if (has(body, 'items')) {
    // Replaces the whole service list; must contain at least one service.
    const items = parseItems(body, fieldErrors);
    if (items !== null) patch.items = items;
  }

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return patch;
}

module.exports = { validateCreatePackage, validateUpdatePackage, CATEGORIES, STATUSES };