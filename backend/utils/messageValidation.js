// T30 — validation for reminders and promotions (JSON bodies).
const { fail } = require('./servicesValidation');

const CHANNELS = ['sms', 'email', 'whatsapp'];
const TYPES = ['appointment_confirmation', 'reschedule_link', 'contact', 'next_visit_reminder', 'receipt_share', 'promotion'];
const STATUSES = ['pending', 'sent', 'failed', 'cancelled', 'suppressed'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function str(body, key) {
  return typeof body[key] === 'string' ? body[key].trim() : '';
}

/** Validate GET/POST /api/v1/messages/preferences. */
function validatePreferences(body = {}) {
  const fieldErrors = {};

  const smsEnabled = typeof body.sms_enabled === 'boolean' ? body.sms_enabled : true;
  const emailEnabled = typeof body.email_enabled === 'boolean' ? body.email_enabled : true;
  const whatsappEnabled = typeof body.whatsapp_enabled === 'boolean' ? body.whatsapp_enabled : false;
  const promotionalOptIn = typeof body.promotional_opt_in === 'boolean' ? body.promotional_opt_in : false;
  const promotionalOptedOut = typeof body.promotional_opted_out === 'boolean' ? body.promotional_opted_out : false;

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { smsEnabled, emailEnabled, whatsappEnabled, promotionalOptIn, promotionalOptedOut };
}

/** Validate POST /api/v1/messages/reminders. */
function validateReminder(body = {}) {
  const fieldErrors = {};

  const customerId = Number(body.customer_id);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    fieldErrors.customer_id = 'Choose a valid customer.';
  }

  const type = str(body, 'type');
  if (!TYPES.includes(type)) fieldErrors.type = 'Choose a valid reminder type.';

  const channel = str(body, 'channel');
  if (!CHANNELS.includes(channel)) fieldErrors.channel = 'Choose sms, email or whatsapp.';

  const scheduledFor = str(body, 'scheduled_for');
  if (!DATE_RE.test(scheduledFor)) fieldErrors.scheduled_for = 'Choose a valid date.';
  const scheduledTime = str(body, 'scheduled_time');
  if (scheduledTime && !TIME_RE.test(scheduledTime)) fieldErrors.scheduled_time = 'Choose a valid time (HH:MM).';

  const content = str(body, 'content');
  if (!content) fieldErrors.content = 'Enter the message content.';

  const referenceType = str(body, 'reference_type');
  const referenceId = Number(body.reference_id ?? body.appointment_id);
  if (!Number.isInteger(referenceId) || referenceId <= 0) fieldErrors.reference_id = 'Enter a valid reference id.';

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { customerId, type, channel, scheduledFor, scheduledTime, content, referenceType, referenceId };
}

module.exports = { validatePreferences, validateReminder, CHANNELS, TYPES, STATUSES };