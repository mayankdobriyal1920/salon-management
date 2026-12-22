// Validation for /api/v1/attendance. JSON bodies: all values arrive as-is.
const { fail } = require('./servicesValidation');

const STATUSES = ['present', 'late', 'leave', 'absent'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function str(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** Validate a bulk mark request for one date and one or more staff ids. */
function validateMarkAttendance(body = {}) {
  const fieldErrors = {};

  const day = str(body.day);
  if (!DATE_RE.test(day) || Number.isNaN(Date.parse(`${day}T12:00:00Z`))) {
    fieldErrors.day = 'Choose a valid date.';
  }

  const status = str(body.status);
  if (!STATUSES.includes(status)) {
    fieldErrors.status = 'Choose a valid attendance status.';
  }

  const rawIds = body.staffIds;
  const staffIds = [];
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    fieldErrors.staffIds = 'Select at least one staff member.';
  } else {
    for (const value of rawIds) {
      const id = Number(value);
      if (!Number.isInteger(id) || id <= 0) {
        fieldErrors.staffIds = 'Select at least one staff member.';
        break;
      }
      if (!staffIds.includes(id)) staffIds.push(id);
    }
  }

  const checkIn = str(body.checkIn) || null;
  const checkOut = str(body.checkOut) || null;
  if (checkIn && checkIn.length > 20) fieldErrors.checkIn = 'Check-in is too long.';
  if (checkOut && checkOut.length > 20) fieldErrors.checkOut = 'Check-out is too long.';

  const notes = str(body.notes) || null;
  if (notes && notes.length > 250) {
    fieldErrors.notes = 'Remarks must be 250 characters or fewer.';
  }

  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  return { day, status, staffIds, checkIn, checkOut, notes };
}

module.exports = { validateMarkAttendance };