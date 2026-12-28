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

const ACTIONS = ['check-in', 'break-start', 'break-end', 'check-out'];

/** POST /api/v1/attendance/action — one-tap { staffId, day?, action }. */
function validateAction(body = {}) {
  const fieldErrors = {};
  const staffId = Number(body.staffId);
  if (!Number.isInteger(staffId) || staffId <= 0) {
    fieldErrors.staffId = 'Choose a staff member.';
  }
  const day = str(body.day);
  if (day && !DATE_RE.test(day)) {
    fieldErrors.day = 'Choose a valid date.';
  }
  const action = str(body.action);
  if (!ACTIONS.includes(action)) {
    fieldErrors.action = 'Choose check-in, break, or check-out.';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { staffId, day: day || null, action };
}

/** POST /api/v1/attendance/leave — { staffId, startDate, endDate?, reason? }. */
function validateLeave(body = {}) {
  const fieldErrors = {};
  const staffId = Number(body.staffId);
  if (!Number.isInteger(staffId) || staffId <= 0) {
    fieldErrors.staffId = 'Choose a staff member.';
  }
  const startDate = str(body.startDate);
  if (!DATE_RE.test(startDate)) {
    fieldErrors.startDate = 'Choose a valid start date.';
  }
  let endDate = str(body.endDate);
  if (!endDate) endDate = startDate;
  if (!DATE_RE.test(endDate)) {
    fieldErrors.endDate = 'Choose a valid end date.';
  }
  if (startDate && endDate && endDate < startDate) {
    fieldErrors.endDate = 'End date cannot be before the start date.';
  }
  const reason = str(body.reason) || null;
  if (reason && reason.length > 300) {
    fieldErrors.reason = 'Reason must be 300 characters or fewer.';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { staffId, startDate, endDate, reason };
}

/** PATCH /api/v1/attendance/:id/correction — authorised correction. */
function validateCorrection(body = {}) {
  const fieldErrors = {};
  const reason = str(body.reason);
  if (!reason || reason.length > 300) {
    fieldErrors.reason = 'A reason is required so the correction stays on record (1–300 characters).';
  }
  const patch = {};
  if (body.status !== undefined) {
    const status = str(body.status);
    if (!STATUSES.includes(status)) {
      fieldErrors.status = 'Choose a valid attendance status.';
    } else {
      patch.status = status;
    }
  }
  if (body.checkIn !== undefined) {
    const checkIn = str(body.checkIn) || null;
    if (checkIn && checkIn.length > 20) fieldErrors.checkIn = 'Check-in is too long.';
    patch.checkIn = checkIn;
  }
  if (body.checkOut !== undefined) {
    const checkOut = str(body.checkOut) || null;
    if (checkOut && checkOut.length > 20) fieldErrors.checkOut = 'Check-out is too long.';
    patch.checkOut = checkOut;
  }
  if (body.notes !== undefined) {
    const notes = str(body.notes) || null;
    if (notes && notes.length > 250) fieldErrors.notes = 'Remarks must be 250 characters or fewer.';
    patch.notes = notes;
  }
  if (!Object.keys(patch).length && !fieldErrors.reason) {
    fieldErrors.fields = 'Change at least one field to correct.';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { ...patch, reason };
}

module.exports = { validateMarkAttendance, validateAction, validateLeave, validateCorrection, ACTIONS };