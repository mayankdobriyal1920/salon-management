// Validation for /api/v1/appointments and the customer lookup (JSON bodies).
const { fail } = require('./servicesValidation');

const CUSTOMER_TYPES = ['women', 'men', 'child'];
const STATUSES = ['confirmed', 'waiting', 'in-service', 'ready-to-pay', 'completed', 'cancelled', 'no-show'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function str(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** Normalize a phone to digits with a leading + (country code preserved). */
function normalizePhone(value) {
  const raw = str(value);
  const hasPlus = raw.startsWith('+');
  const digits = raw.replace(/\D/g, '');
  return (hasPlus ? '+' : '') + digits;
}

function validateCustomer(body = {}) {
  const fieldErrors = {};
  const phone = normalizePhone(body.phone);
  if (!/^\+?\d{4,20}$/.test(phone) || phone.replace(/\D/g, '').length < 4) {
    fieldErrors.phone = 'Enter a valid phone number.';
  }
  const name = str(body.name);
  if (!name || name.length > 120) fieldErrors.name = 'Enter the customer name.';
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return {
    phone,
    name,
    email: str(body.email) || null,
    gender: str(body.gender) || null,
    dob: str(body.dob) || null,
  };
}

/** Validate an appointment create/update payload. */
function validateAppointment(body = {}) {
  const fieldErrors = {};
  const customer = validateCustomer(body);

  const customerType = str(body.customerType) || 'women';
  if (!CUSTOMER_TYPES.includes(customerType)) {
    fieldErrors.customerType = 'Choose a customer type.';
  }

  const date = str(body.date);
  if (!DATE_RE.test(date)) fieldErrors.date = 'Choose a valid date.';

  const startTime = str(body.startTime);
  if (!TIME_RE.test(startTime)) fieldErrors.startTime = 'Choose a valid start time.';

  const duration = Number(body.durationMinutes);
  if (!Number.isInteger(duration) || duration < 5 || duration > 720) {
    fieldErrors.durationMinutes = 'Duration must be between 5 and 720 minutes.';
  }

  const staffId = body.staffId === undefined || body.staffId === null || body.staffId === ''
    ? null : Number(body.staffId);
  if (staffId !== null && (!Number.isInteger(staffId) || staffId <= 0)) {
    fieldErrors.staffId = 'Invalid staff member.';
  }
  const resourceId = body.resourceId === undefined || body.resourceId === null || body.resourceId === ''
    ? null : Number(body.resourceId);
  if (resourceId !== null && (!Number.isInteger(resourceId) || resourceId <= 0)) {
    fieldErrors.resourceId = 'Invalid resource.';
  }

  const rawServices = body.services;
  const services = [];
  if (!Array.isArray(rawServices) || rawServices.length === 0) {
    fieldErrors.services = 'Select at least one service.';
  } else {
    for (const item of rawServices) {
      const serviceId = Number(item?.serviceId ?? item?.id);
      const quantity = item?.quantity === undefined ? 1 : Number(item.quantity);
      if (!Number.isInteger(serviceId) || serviceId <= 0) {
        fieldErrors.services = 'Invalid service selection.';
        break;
      }
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
        fieldErrors.services = 'Invalid service quantity.';
        break;
      }
      if (!services.some((entry) => entry.serviceId === serviceId)) {
        services.push({ serviceId, quantity });
      }
    }
  }

  const status = str(body.status) || 'confirmed';
  if (!STATUSES.includes(status)) fieldErrors.status = 'Invalid status.';

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return {
    customer,
    customerType,
    date,
    startTime,
    durationMinutes: duration,
    staffId,
    resourceId,
    services,
    status,
    notes: str(body.notes) || null,
  };
}

module.exports = { validateCustomer, validateAppointment, CUSTOMER_TYPES, STATUSES };
