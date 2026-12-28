// Validation for T23 day-close endpoints.
const ApiError = require('./ApiError');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function str(body, key) {
  const value = body[key];
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function fail(fieldErrors) {
  throw new ApiError(400, 'Validation failed', {
    code: 'VALIDATION_ERROR',
    fieldErrors,
  });
}

/** Parse a non-negative money amount (paise-precise). */
function parseMoney(raw, fieldErrors, field) {
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0) {
    fieldErrors[field] = 'Enter zero or more.';
    return null;
  }
  const paisa = Math.round(amount * 100);
  if (Math.abs(amount * 100 - paisa) > 1e-6) {
    fieldErrors[field] = 'Amount can have at most 2 decimal places.';
    return null;
  }
  if (paisa > 999999999999) {
    fieldErrors[field] = 'Amount is too large.';
    return null;
  }
  return paisa / 100;
}

/** POST /day-close/close — { closingDate?, openingCash, countedCash, discrepancyReason? }. */
function validateClose(body = {}) {
  const fieldErrors = {};

  let closingDate = null;
  if (body.closingDate !== undefined && body.closingDate !== null && body.closingDate !== '') {
    const raw = str(body, 'closingDate');
    if (!DATE_RE.test(raw)) {
      fieldErrors.closingDate = 'Choose a valid date.';
    } else {
      closingDate = raw;
    }
  }

  const openingCash = parseMoney(body.openingCash, fieldErrors, 'openingCash');
  const countedCash = parseMoney(body.countedCash, fieldErrors, 'countedCash');

  const discrepancyReason = str(body, 'discrepancyReason');
  if (discrepancyReason.length > 500) {
    fieldErrors.discrepancyReason = 'Reason must be 500 characters or fewer.';
  }

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { closingDate, openingCash, countedCash, discrepancyReason: discrepancyReason || null };
}

/** POST /day-close/:id/reopen — { reason }. */
function validateReopen(body = {}) {
  const fieldErrors = {};
  const reason = str(body, 'reason');
  if (!reason) {
    fieldErrors.reason = 'A reason is required so the reopening stays on record.';
  } else if (reason.length > 500) {
    fieldErrors.reason = 'Reason must be 500 characters or fewer.';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { reason };
}

/** GET /day-close/history — optional from/to date bounds. */
function validateHistory(body = {}, query = {}) {
  const fieldErrors = {};
  const pick = (key) => {
    const raw = query[key] !== undefined ? String(query[key]) : str(body, key);
    if (raw === '' || raw === undefined) return null;
    if (!DATE_RE.test(raw)) {
      fieldErrors[key] = 'Choose a valid date.';
      return null;
    }
    return raw;
  };
  const from = pick('from');
  const to = pick('to');
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { from, to };
}

module.exports = { validateClose, validateReopen, validateHistory };