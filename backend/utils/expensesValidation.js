// Validation for POST/PATCH /api/v1/expenses (multipart/form-data).
const { fail } = require('./servicesValidation');

const CATEGORIES = [
  'Rent', 'Utilities', 'Staff Salaries', 'Inventory Purchase',
  'Marketing & Ads', 'Salon Supplies', 'Maintenance', 'Equipment',
  'Transport', 'Other',
];
const PAYMENT_METHODS = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Cheque'];
const STATUSES = ['paid', 'pending', 'overdue'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function str(body, key) {
  return typeof body[key] === 'string' ? body[key].trim() : '';
}

function has(body, key) {
  return Object.prototype.hasOwnProperty.call(body, key);
}

function checkFields(fieldErrors, body, patch, { requireAll }) {
  if (requireAll || has(body, 'expenseNumber')) {
    patch.expenseNumber = str(body, 'expenseNumber').toUpperCase();
    if (patch.expenseNumber.length < 1 || patch.expenseNumber.length > 24) {
      fieldErrors.expenseNumber = 'Enter the expense number (1–24 characters).';
    }
  }
  if (requireAll || has(body, 'title')) {
    patch.title = str(body, 'title');
    if (patch.title.length < 1 || patch.title.length > 120) {
      fieldErrors.title = 'Enter the expense title (1–120 characters).';
    }
  }
  if (requireAll || has(body, 'category')) {
    patch.category = str(body, 'category');
    if (!CATEGORIES.includes(patch.category)) fieldErrors.category = 'Choose an expense category.';
  }
  if (requireAll || has(body, 'amount')) {
    patch.amount = Number(str(body, 'amount'));
    if (!Number.isFinite(patch.amount) || patch.amount <= 0) {
      fieldErrors.amount = 'Enter an amount greater than zero.';
    }
  }
  if (requireAll || has(body, 'expenseDate')) {
    const raw = str(body, 'expenseDate');
    if (!DATE_RE.test(raw)) fieldErrors.expenseDate = 'Choose a valid expense date.';
    patch.expenseDate = raw;
  }
  if (requireAll || has(body, 'paymentMethod')) {
    patch.paymentMethod = str(body, 'paymentMethod') || 'UPI';
    if (!PAYMENT_METHODS.includes(patch.paymentMethod)) {
      fieldErrors.paymentMethod = 'Choose a payment method.';
    }
  }
  if (requireAll || has(body, 'status')) {
    patch.status = str(body, 'status') || 'paid';
    if (!STATUSES.includes(patch.status)) fieldErrors.status = 'Invalid status.';
  }
  if (requireAll || has(body, 'vendor')) {
    patch.vendor = str(body, 'vendor') || null;
    if ((patch.vendor || '').length > 120) {
      fieldErrors.vendor = 'Vendor must be 120 characters or fewer.';
    }
  }
  if (requireAll || has(body, 'referenceNo')) {
    patch.referenceNo = str(body, 'referenceNo') || null;
    if ((patch.referenceNo || '').length > 60) {
      fieldErrors.referenceNo = 'Reference must be 60 characters or fewer.';
    }
  }
  if (requireAll || has(body, 'notes')) {
    patch.notes = str(body, 'notes') || null;
    if ((patch.notes || '').length > 300) {
      fieldErrors.notes = 'Notes must be 300 characters or fewer.';
    }
  }
}

function validateCreateExpense(body = {}) {
  const fieldErrors = {};
  const patch = {};
  checkFields(fieldErrors, body, patch, { requireAll: true });
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return patch;
}

function validateUpdateExpense(body = {}) {
  const fieldErrors = {};
  const patch = {};
  checkFields(fieldErrors, body, patch, { requireAll: false });
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return patch;
}

module.exports = { validateCreateExpense, validateUpdateExpense, CATEGORIES, PAYMENT_METHODS, STATUSES };