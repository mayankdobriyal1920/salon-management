// Validation for POST/PATCH /api/v1/inventory/suppliers (multipart/form-data).
const { fail } = require('./servicesValidation');

const TYPES = ['Product Supplier', 'Brand Distributor', 'Distributor', 'General Supplier'];
const STATUSES = ['active', 'on_hold', 'inactive', 'draft'];
const CATEGORIES = ['Hair Care', 'Skin Care', 'Salon Essentials', 'Waxing', 'Other'];
const PAYMENT_TERMS = [
  'Net 30 Days', 'Net 15 Days', 'Net 45 Days', 'Net 60 Days',
  'Due on Receipt', 'Advance Payment',
];
const CURRENCIES = ['INR (₹)', 'USD ($)', 'SGD ($)', 'EUR (€)', 'GBP (£)'];

function str(body, key) {
  return typeof body[key] === 'string' ? body[key].trim() : '';
}

function has(body, key) {
  return Object.prototype.hasOwnProperty.call(body, key);
}

function checkText(fieldErrors, body, patch, key, label, max, { required = false, requireAll = false } = {}) {
  if (!has(body, key)) {
    if (requireAll && required) fieldErrors[key] = `Enter the ${label}.`;
    return;
  }
  const value = str(body, key);
  if (required && !value) {
    fieldErrors[key] = `Enter the ${label}.`;
  } else if (value.length > max) {
    fieldErrors[key] = `${label} must be ${max} characters or fewer.`;
  }
  patch[key] = value || null;
}

function checkFields(fieldErrors, body, patch, { requireAll }) {
  checkText(fieldErrors, body, patch, 'supplierCode', 'supplier code', 24, { required: true, requireAll });
  checkText(fieldErrors, body, patch, 'name', 'supplier name', 90, { required: true, requireAll });
  checkText(fieldErrors, body, patch, 'contact', 'contact person', 70, { required: true, requireAll });
  checkText(fieldErrors, body, patch, 'phone', 'phone', 30, { required: true, requireAll });
  checkText(fieldErrors, body, patch, 'email', 'email', 110, { required: true, requireAll });
  checkText(fieldErrors, body, patch, 'billingAddress', 'billing address', 500, { required: true, requireAll });
  checkText(fieldErrors, body, patch, 'shippingAddress', 'shipping address', 500);
  checkText(fieldErrors, body, patch, 'gstin', 'GSTIN', 20);
  checkText(fieldErrors, body, patch, 'pan', 'PAN', 12);
  checkText(fieldErrors, body, patch, 'notes', 'notes', 300);

  if (patch.supplierCode !== undefined) patch.supplierCode = patch.supplierCode.toUpperCase();
  if (patch.gstin !== undefined) patch.gstin = patch.gstin?.toUpperCase() || null;
  if (patch.pan !== undefined) patch.pan = patch.pan?.toUpperCase() || null;

  if (requireAll || has(body, 'type')) {
    patch.type = str(body, 'type') || 'Product Supplier';
    if (!TYPES.includes(patch.type)) fieldErrors.type = 'Choose a supplier type.';
  }
  if (requireAll || has(body, 'status')) {
    patch.status = str(body, 'status') || 'active';
    if (!STATUSES.includes(patch.status)) fieldErrors.status = 'Invalid status.';
  }
  if (requireAll || has(body, 'category')) {
    patch.category = str(body, 'category') || null;
    if (patch.category && !CATEGORIES.includes(patch.category)) {
      fieldErrors.category = 'Choose a valid category.';
    }
  }
  if (requireAll || has(body, 'paymentTerms')) {
    patch.paymentTerms = str(body, 'paymentTerms') || 'Net 30 Days';
    if (!PAYMENT_TERMS.includes(patch.paymentTerms)) {
      fieldErrors.paymentTerms = 'Choose valid payment terms.';
    }
  }
  if (requireAll || has(body, 'currency')) {
    patch.currency = str(body, 'currency') || 'INR (₹)';
    if (!CURRENCIES.includes(patch.currency)) fieldErrors.currency = 'Choose a currency.';
  }
  if (requireAll || has(body, 'creditLimit')) {
    const raw = str(body, 'creditLimit');
    patch.creditLimit = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(patch.creditLimit) || patch.creditLimit < 0) {
      fieldErrors.creditLimit = 'Enter a valid credit limit (0 or more).';
    }
  }
  if (requireAll || has(body, 'deliveryLeadDays')) {
    const raw = str(body, 'deliveryLeadDays');
    patch.deliveryLeadDays = raw === '' ? 0 : Number(raw);
    if (!Number.isInteger(patch.deliveryLeadDays) || patch.deliveryLeadDays < 0 || patch.deliveryLeadDays > 999) {
      fieldErrors.deliveryLeadDays = 'Delivery lead time must be between 0 and 999 days.';
    }
  }
  if (requireAll || has(body, 'sameAsBilling')) {
    patch.sameAsBilling = requireAll && !has(body, 'sameAsBilling')
      ? true
      : str(body, 'sameAsBilling') === 'true';
  }
}

function validateCreateSupplier(body = {}) {
  const fieldErrors = {};
  const patch = {};
  checkFields(fieldErrors, body, patch, { requireAll: true });
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return patch;
}

function validateUpdateSupplier(body = {}) {
  const fieldErrors = {};
  const patch = {};
  checkFields(fieldErrors, body, patch, { requireAll: false });
  if (has(body, 'removeAttachment')) {
    patch.removeAttachment = str(body, 'removeAttachment') === 'true';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return patch;
}

module.exports = {
  validateCreateSupplier,
  validateUpdateSupplier,
  TYPES,
  STATUSES,
  CATEGORIES,
  PAYMENT_TERMS,
  CURRENCIES,
};