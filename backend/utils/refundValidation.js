// Validation for T21 bill refunds: request + resolution bodies.
const ApiError = require('./ApiError');

const METHODS = ['cash', 'card', 'upi'];
const RESOLVE_ACTIONS = ['completed', 'rejected'];

function str(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function fail(fieldErrors) {
  throw new ApiError(400, 'Validation failed', {
    code: 'VALIDATION_ERROR',
    fieldErrors,
  });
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

/** POST /bills/:id/refunds — { amount, reason, method? }. */
function validateRefundRequest(body = {}) {
  const fieldErrors = {};
  const amount = parseAmount(body.amount, fieldErrors);

  const reason = str(body.reason);
  if (!reason) {
    fieldErrors.reason = 'A reason is required for the record.';
  } else if (reason.length > 500) {
    fieldErrors.reason = 'Reason is too long (500 characters max).';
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

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { amount, reason, method };
}

/** POST /bills/:id/refunds/:refundId/resolve — { action, note? }. */
function validateRefundResolution(body = {}) {
  const fieldErrors = {};
  const action = str(body.action).toLowerCase();
  if (!RESOLVE_ACTIONS.includes(action)) {
    fieldErrors.action = 'Choose completed or rejected.';
  }

  const note = str(body.note);
  if (note.length > 500) {
    fieldErrors.note = 'Note is too long (500 characters max).';
  }

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { action, note: note || null };
}

module.exports = { validateRefundRequest, validateRefundResolution, METHODS };