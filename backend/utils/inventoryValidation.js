// Validation for /api/v1/inventory/products (multipart/form-data — every
// field arrives as a string; checkboxes use 'true'/'false').
const { fail } = require('./servicesValidation');

const CATEGORIES = ['Hair Care', 'Skin Care', 'Salon Essentials', 'Waxing'];
const UNITS = ['Bottle', 'Jar', 'Box', 'Pack', 'Tin', 'Piece', 'Tube'];
// T24: retail vs salon-use, and content measures for the dual-unit count.
const USAGE_TYPES = ['sell', 'service', 'both'];
const CONTENT_UNITS = ['ml', 'l', 'g', 'kg'];
const TAX_RATES = ['0% GST', '5% GST', '12% GST', '18% GST', '28% GST'];
// T25: wastage, damaged stock and returns are recorded separately.
const MOVEMENT_TYPES = ['Stock In', 'Stock Out', 'Adjustment', 'Transfer', 'Wastage', 'Damage', 'Return'];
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

function nonNegative(fieldErrors, key, raw, label, fallback = 0, { integer = false } = {}) {
  if (raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || (integer && !Number.isInteger(value))) {
    fieldErrors[key] = `Enter a valid ${label} (0 or more).`;
    return fallback;
  }
  return value;
}

function optionalText(fieldErrors, key, value, max, label) {
  if (value.length > max) {
    fieldErrors[key] = `${label} must be ${max} characters or fewer.`;
  }
}

/** Shared field checks for create + patch. */
function checkFields(fieldErrors, body, patch, { requireAll }) {
  if (requireAll || has(body, 'name')) {
    patch.name = str(body, 'name');
    if (patch.name.length < 1 || patch.name.length > 100) {
      fieldErrors.name = 'Enter the product name (1–100 characters).';
    }
  }
  if (requireAll || has(body, 'sku')) {
    patch.sku = str(body, 'sku');
    if (patch.sku.length < 1 || patch.sku.length > 40) {
      fieldErrors.sku = 'Enter the SKU (1–40 characters).';
    }
  }
  if (requireAll || has(body, 'barcode')) {
    patch.barcode = str(body, 'barcode') || null;
    optionalText(fieldErrors, 'barcode', patch.barcode || '', 50, 'Barcode');
  }
  if (requireAll || has(body, 'category')) {
    patch.category = str(body, 'category');
    if (!CATEGORIES.includes(patch.category)) fieldErrors.category = 'Choose a category.';
  }
  if (requireAll || has(body, 'subCategory')) {
    patch.subCategory = str(body, 'subCategory') || null;
  }
  if (requireAll || has(body, 'brand')) {
    patch.brand = str(body, 'brand');
    if (patch.brand.length < 1 || patch.brand.length > 120) {
      fieldErrors.brand = 'Enter the brand (1–120 characters).';
    }
  }
  if (requireAll || has(body, 'quantity')) {
    patch.quantity = nonNegative(fieldErrors, 'quantity', str(body, 'quantity'), 'opening stock', 0, { integer: true });
  }
  if (requireAll || has(body, 'unit')) {
    patch.unit = str(body, 'unit');
    if (!UNITS.includes(patch.unit)) fieldErrors.unit = 'Choose a unit.';
  }
  if (requireAll || has(body, 'reorderLevel')) {
    patch.reorderLevel = nonNegative(fieldErrors, 'reorderLevel', str(body, 'reorderLevel'), 'reorder level', 0, { integer: true });
  }
  if (requireAll || has(body, 'reorderQuantity')) {
    patch.reorderQuantity = nonNegative(fieldErrors, 'reorderQuantity', str(body, 'reorderQuantity'), 'reorder quantity', 0, { integer: true });
  }
  if (requireAll || has(body, 'unitCost')) {
    patch.unitCost = nonNegative(fieldErrors, 'unitCost', str(body, 'unitCost'), 'cost price', 0);
  }
  if (requireAll || has(body, 'sellingPrice')) {
    patch.sellingPrice = nonNegative(fieldErrors, 'sellingPrice', str(body, 'sellingPrice'), 'selling price', 0);
  }
  if (requireAll || has(body, 'taxRate')) {
    patch.taxRate = str(body, 'taxRate') || '18% GST';
    if (!TAX_RATES.includes(patch.taxRate)) fieldErrors.taxRate = 'Choose a valid tax rate.';
  }
  if (requireAll || has(body, 'expiryDate')) {
    const raw = str(body, 'expiryDate');
    if (raw && !DATE_RE.test(raw)) {
      fieldErrors.expiryDate = 'Choose a valid expiry date.';
    }
    patch.expiryDate = raw || null;
  }
  if (requireAll || has(body, 'supplier')) {
    patch.supplier = str(body, 'supplier') || null;
  }
  if (requireAll || has(body, 'description')) {
    patch.description = str(body, 'description') || null;
    optionalText(fieldErrors, 'description', patch.description || '', 300, 'Description');
  }
  if (requireAll || has(body, 'notes')) {
    patch.notes = str(body, 'notes') || null;
    optionalText(fieldErrors, 'notes', patch.notes || '', 300, 'Notes');
  }
  if (requireAll || has(body, 'trackInventory')) {
    patch.trackInventory = bool(body, 'trackInventory', true);
  }
  if (requireAll || has(body, 'expiryApplicable')) {
    patch.expiryApplicable = bool(body, 'expiryApplicable', true);
  }
  if (requireAll || has(body, 'batchTracking')) {
    patch.batchTracking = bool(body, 'batchTracking', false);
  }
  if (requireAll || has(body, 'shelfLifeDays')) {
    patch.shelfLifeDays = nonNegative(fieldErrors, 'shelfLifeDays', str(body, 'shelfLifeDays'), 'shelf life', 0, { integer: true });
  }
  // T24: usage type — sell to customers, use in service, or both.
  if (requireAll || has(body, 'usageType')) {
    patch.usageType = str(body, 'usageType') || 'sell';
    if (!USAGE_TYPES.includes(patch.usageType)) {
      fieldErrors.usageType = 'Choose how this product is used.';
    }
  }
  // T24: content size (dual-unit count) — the pair must be complete or
  // absent; incompatible/half-specified units cannot be mixed.
  if (requireAll || has(body, 'contentQuantity') || has(body, 'contentUnit')) {
    const quantityRaw = has(body, 'contentQuantity') ? str(body, 'contentQuantity') : undefined;
    const unitRaw = has(body, 'contentUnit') ? str(body, 'contentUnit') : undefined;
    const quantity = quantityRaw === undefined ? patch.contentQuantity
      : quantityRaw === '' ? null : Number(quantityRaw);
    const unit = unitRaw === undefined ? patch.contentUnit
      : unitRaw === '' ? null : unitRaw;
    if (quantity !== null && quantity !== undefined) {
      if (!Number.isFinite(quantity) || quantity <= 0) {
        fieldErrors.contentQuantity = 'Enter a valid content size (greater than zero).';
      }
    }
    if (unit !== null && unit !== undefined && !CONTENT_UNITS.includes(unit)) {
      fieldErrors.contentUnit = 'Choose ml, l, g or kg.';
    }
    const quantityMissing = quantity === null || quantity === undefined;
    const unitMissing = unit === null || unit === undefined;
    if (quantityMissing !== unitMissing) {
      fieldErrors.contentQuantity = 'Content size needs both a number and a unit (or neither).';
      fieldErrors.contentUnit = 'Content size needs both a number and a unit (or neither).';
    }
    patch.contentQuantity = quantity === undefined ? undefined : quantity;
    patch.contentUnit = unit === undefined ? undefined : unit;
  }
  // T24: pack conversion — base units per purchase pack.
  if (requireAll || has(body, 'packSize')) {
    const packRaw = str(body, 'packSize');
    if (packRaw === '') {
      patch.packSize = 1;
    } else {
      const pack = Number(packRaw);
      if (!Number.isInteger(pack) || pack < 1) {
        fieldErrors.packSize = 'Pack size must be a whole number of 1 or more.';
      } else {
        patch.packSize = pack;
      }
    }
  }
  if (requireAll || has(body, 'isDraft')) {
    patch.isDraft = bool(body, 'isDraft', false);
  }
}

function validateCreateProduct(body = {}) {
  const fieldErrors = {};
  const patch = {};
  checkFields(fieldErrors, body, patch, { requireAll: true });
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return patch;
}

function validateUpdateProduct(body = {}) {
  const fieldErrors = {};
  const patch = {};
  checkFields(fieldErrors, body, patch, { requireAll: false });
  if (has(body, 'removeImage')) {
    patch.removeImage = str(body, 'removeImage') === 'true';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return patch;
}

/** Signed stock change + reason for POST /:id/adjust (JSON or form). */
function validateAdjustment(body = {}) {
  const fieldErrors = {};
  const change = Number(body.change);
  if (!Number.isInteger(change) || change === 0) {
    fieldErrors.change = 'Enter a non-zero whole-number stock change.';
  }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (!reason || reason.length > 100) {
    fieldErrors.reason = 'Enter a reason (1–100 characters).';
  }
  const type = typeof body.type === 'string' && body.type ? body.type : 'Adjustment';
  if (!MOVEMENT_TYPES.includes(type)) {
    fieldErrors.type = 'Choose a valid movement type.';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { change, reason, type };
}

/** POST /api/v1/inventory/recipes — { serviceId, productId, amount, notes? }
 *  (T25 service stock recipe). Amount is in the product's content unit when
 *  the product has a content size; otherwise whole units (integer). */
function validateRecipe(body = {}) {
  const fieldErrors = {};
  const serviceId = Number(body.serviceId);
  if (!Number.isInteger(serviceId) || serviceId <= 0) {
    fieldErrors.serviceId = 'Choose a service.';
  }
  const productId = Number(body.productId);
  if (!Number.isInteger(productId) || productId <= 0) {
    fieldErrors.productId = 'Choose a product.';
  }
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    fieldErrors.amount = 'Enter the amount used per service (greater than zero).';
  }
  const integerAmount = body.integerAmount === true;
  if (integerAmount && (!Number.isInteger(amount) || amount <= 0)) {
    fieldErrors.amount = 'This product is counted in whole units — enter a whole number.';
  }
  const notes = str(body, 'notes');
  if (notes.length > 300) {
    fieldErrors.notes = 'Notes must be 300 characters or fewer.';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { serviceId, productId, amount, notes: notes || null };
}

/** POST /api/v1/inventory/products/:id/count — { counted, reason } (T24). */
function validateCount(body = {}) {
  const fieldErrors = {};
  const counted = Number(body.counted);
  if (!Number.isInteger(counted) || counted < 0) {
    fieldErrors.counted = 'Enter the counted stock as a whole number (0 or more).';
  }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (!reason || reason.length > 300) {
    fieldErrors.reason = 'Enter a reason for the correction (1–300 characters).';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { counted, reason };
}

module.exports = {
  validateCreateProduct,
  validateUpdateProduct,
  validateAdjustment,
  validateCount,
  validateRecipe,
  CATEGORIES,
  UNITS,
  USAGE_TYPES,
  CONTENT_UNITS,
  TAX_RATES,
  MOVEMENT_TYPES,
};