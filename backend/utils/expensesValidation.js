// Validation for POST/PATCH /api/v1/expenses (multipart/form-data).
const { fail } = require('./servicesValidation');

const CATEGORIES = [
  'Rent', 'Utilities', 'Staff Salaries', 'Inventory Purchase',
  'Marketing & Ads', 'Salon Supplies', 'Maintenance', 'Equipment',
  'Transport', 'Other',
];
const PAYMENT_METHODS = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Cheque'];
const STATUSES = ['paid', 'pending', 'overdue'];
// T22: money-out events that are not classified as expenses.
const ENTRY_TYPES = ['expense', 'cash_withdrawal', 'staff_advance', 'supplier_payment'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function str(body, key) {
  const value = body[key];
  if (typeof value === 'string') return value.trim();
  // JSON clients send numbers (amount: 50); multipart always sends strings.
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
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
  // T22: entry classification (defaults handled by the DB column).
  if (has(body, 'entryType')) {
    patch.entryType = str(body, 'entryType');
    if (!ENTRY_TYPES.includes(patch.entryType)) {
      fieldErrors.entryType = 'Choose a valid entry type.';
    }
  }
  // T22: supplier payments may reference the purchase they settle.
  if (has(body, 'purchaseOrderId')) {
    const raw = str(body, 'purchaseOrderId');
    if (raw === '') {
      patch.purchaseOrderId = null;
    } else {
      const id = Number(raw);
      if (!Number.isInteger(id) || id <= 0) {
        fieldErrors.purchaseOrderId = 'Invalid purchase order.';
      } else {
        patch.purchaseOrderId = id;
      }
    }
  }
}

/** POST /api/v1/expenses/:id/cancel — { reason } (T22 correction undo). */
function validateCancelExpense(body = {}) {
  const fieldErrors = {};
  const reason = str(body, 'reason');
  if (!reason) {
    fieldErrors.reason = 'A reason is required so the correction stays on record.';
  } else if (reason.length > 500) {
    fieldErrors.reason = 'Reason must be 500 characters or fewer.';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { reason };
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

module.exports = {
  validateCreateExpense,
  validateUpdateExpense,
  validateCancelExpense,
  CATEGORIES,
  PAYMENT_METHODS,
  STATUSES,
  ENTRY_TYPES,
};