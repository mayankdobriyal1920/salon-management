// Validation for /api/v1/roster (JSON bodies).
const { fail } = require('./servicesValidation');

const ICONS = ['sun', 'moon', 'clock'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function str(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** Create or fully replace a shift definition. */
function validateShift(body = {}) {
  const fieldErrors = {};
  const name = str(body.name);
  if (!name || name.length > 60) fieldErrors.name = 'Enter a shift name (up to 60 characters).';

  const tag = str(body.tag).toUpperCase();
  if (!tag || tag.length > 2) fieldErrors.tag = 'Enter a shift tag (1–2 characters).';

  const startTime = str(body.startTime);
  const endTime = str(body.endTime);
  if (!TIME_RE.test(startTime)) fieldErrors.startTime = 'Enter a valid start time.';
  if (!TIME_RE.test(endTime)) fieldErrors.endTime = 'Enter a valid end time.';

  const icon = str(body.icon) || 'clock';
  if (!ICONS.includes(icon)) fieldErrors.icon = 'Choose a valid shift icon.';

  const isActive = body.isActive === undefined ? true : body.isActive === true;

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { name, tag, startTime, endTime, icon, isActive };
}

/** Partial rules update; only present keys are changed. */
function validateRules(body = {}) {
  const fieldErrors = {};
  const patch = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key);

  const rules = [
    ['breakDuration', 0, 480],
    ['checkInGrace', 0, 120],
    ['checkOutGrace', 0, 120],
    ['overtimeAfter', 1, 24],
  ];
  for (const [key, min, max] of rules) {
    if (!has(key)) continue;
    const value = Number(body[key]);
    if (!Number.isFinite(value) || value < min || value > max) {
      fieldErrors[key] = `Enter a value between ${min} and ${max}.`;
    } else {
      patch[key] = value;
    }
  }
  if (has('autoAssign')) patch.autoAssign = body.autoAssign === true;

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return patch;
}

/** Bulk cell update: array of { staffId, day, tag }. */
function validateAssignments(body = {}) {
  const fieldErrors = {};
  const list = body.assignments;
  if (!Array.isArray(list) || list.length === 0 || list.length > 500) {
    fail({ assignments: 'Select at least one roster cell (up to 500).' });
  }

  const assignments = [];
  for (const entry of list) {
    const staffId = Number(entry?.staffId);
    const day = str(entry?.day);
    const tag = str(entry?.tag).toUpperCase();
    if (!Number.isInteger(staffId) || staffId <= 0) {
      fieldErrors.assignments = 'Invalid staff selection.';
      break;
    }
    if (!DATE_RE.test(day)) {
      fieldErrors.assignments = 'Invalid roster date.';
      break;
    }
    if (!tag || tag.length > 2) {
      fieldErrors.assignments = 'Invalid shift tag.';
      break;
    }
    assignments.push({ staffId, day, tag });
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return assignments;
}

module.exports = { validateShift, validateRules, validateAssignments };