// Validation for customer dues endpoints (T19): advances and collected
// payments. Amounts are rupees with at most paise precision (2 decimals).
const ApiError = require('./ApiError');

const METHODS = ['cash', 'card', 'upi'];

function str(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** Parse a money amount: finite, > 0, paise-precise, within NUMERIC(12,2). */
function parseAmount(raw, fieldErrors) {
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount <= 0) {
    fieldErrors.amount = 'Enter an amount greater than zero.';
    return null;
  }
  const paisa = Math.round(amount * 100);
  if (Math.abs(amount * 100 - paisa) > 1e-6) {
    fieldErrors.amount = 'Amount can have at most 2 decimal places.';
    return null;
  }
  if (paisa > 999999999999) {
    fieldErrors.amount = 'Amount is too large.';
    return null;
  }
  return paisa / 100;
}

/** Validate POST /customers/:id/advance — { amount, description? }. */
function validateAdvance(body = {}) {
  const fieldErrors = {};
  const amount = parseAmount(body.amount, fieldErrors);

  const description = str(body.description);
  if (description.length > 500) {
    fieldErrors.description = 'Note is too long (500 characters max).';
  }

  if (Object.keys(fieldErrors).length) {
    throw new ApiError(400, 'Validation failed', {
      code: 'VALIDATION_ERROR',
      fieldErrors,
    });
  }
  return { amount, description: description || null };
}

/** Validate POST /customers/:id/payments — { amount, billId?, method?, description? }. */
function validateCustomerPayment(body = {}) {
  const fieldErrors = {};
  const amount = parseAmount(body.amount, fieldErrors);

  let billId = null;
  if (body.billId !== undefined && body.billId !== null && body.billId !== '') {
    const billIdNum = Number(body.billId);
    if (!Number.isInteger(billIdNum) || billIdNum <= 0) {
      fieldErrors.billId = 'Invalid bill.';
    } else {
      billId = billIdNum;
    }
  }

  let method = null;
  if (body.method !== undefined && body.method !== null && body.method !== '') {
    const methodStr = str(body.method).toLowerCase();
    if (!METHODS.includes(methodStr)) {
      fieldErrors.method = 'Choose cash, card or UPI.';
    } else {
      method = methodStr;
    }
  }

  const description = str(body.description);
  if (description.length > 500) {
    fieldErrors.description = 'Note is too long (500 characters max).';
  }

  if (Object.keys(fieldErrors).length) {
    throw new ApiError(400, 'Validation failed', {
      code: 'VALIDATION_ERROR',
      fieldErrors,
    });
  }
  return { amount, billId, method, description: description || null };
}

module.exports = { validateAdvance, validateCustomerPayment, METHODS };