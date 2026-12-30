// T30 — appointment reminders and promotions.
//
// Reminders are sent via the customer's preferred channel (sms / email /
// whatsapp). Delivery outcome is tracked so failed delivery never blocks
// billing, and opted-out promotions are never sent. Sending goes through
// utils/messageProvider, which records messages in memory in tests (no real
// messages are sent in tests) and can be overridden in production.

const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const messageProvider = require('../utils/messageProvider');
const {
  validatePreferences,
  validateReminder,
} = require('../utils/messageValidation');

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);
const isoTs = (value) => (value instanceof Date ? value.toISOString() : String(value ?? ''));

function serializePreference(row) {
  return {
    id: String(row.id),
    customerId: String(row.customer_id),
    smsEnabled: row.sms_enabled,
    emailEnabled: row.email_enabled,
    whatsappEnabled: row.whatsapp_enabled,
    promotionalOptIn: row.promotional_opt_in,
    promotionalOptedOut: row.promotional_opted_out,
  };
}

function serializeReminder(row) {
  return {
    id: String(row.id),
    customerId: String(row.customer_id),
    appointmentId: row.appointment_id == null ? null : String(row.appointment_id),
    type: row.type,
    channel: row.channel,
    status: row.status,
    scheduledFor: isoTs(row.scheduled_for),
    sentAt: row.sent_at instanceof Date ? row.sent_at.toISOString() : null,
    deliveredAt: row.delivered_at instanceof Date ? row.delivered_at.toISOString() : null,
    failureReason: row.failure_reason,
    attempts: num(row.attempts),
    content: row.content,
  };
}

/** GET /api/v1/messages/preferences — customer channel preference. */
async function preferences(req, res) {
  const salon = salonId(req);
  const customerId = Number(req.query.customer_id);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new ApiError(400, 'Invalid customer id.', { code: 'INVALID_CUSTOMER_ID' });
  }

  const { rows } = await query(
    'SELECT * FROM message_preferences WHERE salon_id = $1 AND customer_id = $2',
    [salon, customerId],
  );
  res.json({ preference: rows[0] ? serializePreference(rows[0]) : null });
}

/** POST /api/v1/messages/preferences — set channel preference + opt-in/out. */
async function setPreferences(req, res) {
  const input = validatePreferences(req.body);
  const salon = salonId(req);
  const customerId = Number(req.body.customer_id);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new ApiError(400, 'Invalid customer id.', { code: 'INVALID_CUSTOMER_ID' });
  }

  const { rows } = await query(
    `INSERT INTO message_preferences
       (salon_id, customer_id, sms_enabled, email_enabled, whatsapp_enabled,
        promotional_opt_in, promotional_opted_out)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (salon_id, customer_id) DO UPDATE SET
       sms_enabled = EXCLUDED.sms_enabled,
       email_enabled = EXCLUDED.email_enabled,
       whatsapp_enabled = EXCLUDED.whatsapp_enabled,
       promotional_opt_in = EXCLUDED.promotional_opt_in,
       promotional_opted_out = EXCLUDED.promotional_opted_out,
       updated_at = now()
     RETURNING *`,
    [salon, customerId, input.smsEnabled, input.emailEnabled, input.whatsappEnabled,
      input.promotionalOptIn, input.promotionalOptedOut],
  );
  res.status(201).json({ preference: serializePreference(rows[0]) });
}

/** POST /api/v1/messages/reminders — create a reminder. */
async function createReminder(req, res) {
  const input = validateReminder(req.body);
  const salon = salonId(req);

  // Customer must belong to this salon.
  const { rows: customerRows } = await query(
    'SELECT id, name, phone, email FROM app_users WHERE id = $1 AND salon_id = $2',
    [input.customerId, salon],
  );
  if (!customerRows[0]) {
    throw new ApiError(404, 'Customer not found.', { code: 'CUSTOMER_NOT_FOUND' });
  }

  const channel = input.channel;
  const customer = customerRows[0];
  const to = channel === 'sms' ? customer.phone : channel === 'email' ? customer.email : null;

  const { rows } = await query(
    `INSERT INTO message_reminders
       (salon_id, customer_id, appointment_id, type, channel, scheduled_for, content)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [salon, input.customerId, input.referenceId, input.type, channel,
      input.scheduledFor + (input.scheduledTime ? ' ' + input.scheduledTime : ' 09:00'),
      input.content],
  );
  res.status(201).json({ reminder: serializeReminder(rows[0]) });
}

/** GET /api/v1/messages/reminders — list reminders (optional filters). */
async function listReminders(req, res) {
  const salon = salonId(req);
  let sql = `SELECT * FROM message_reminders WHERE salon_id = $1`;
  const params = [salon];
  let i = 2;
  if (req.query.customer_id) {
    params.push(Number(req.query.customer_id));
    sql += ` AND customer_id = $${i}`;
    i++;
  }
  if (req.query.status) {
    params.push(req.query.status);
    sql += ` AND status = $${i}`;
    i++;
  }
  if (req.query.type) {
    params.push(req.query.type);
    sql += ` AND type = $${i}`;
    i++;
  }
  sql += ' ORDER BY scheduled_for, id';

  const { rows } = await query(sql, params);
  res.json({ reminders: rows.map(serializeReminder) });
}

/** POST /api/v1/messages/reminders/:id/cancel — suppress a reminder. */
async function cancelReminder(req, res) {
  const reminderId = Number(req.params.id);
  if (!Number.isInteger(reminderId) || reminderId <= 0) {
    throw new ApiError(400, 'Invalid reminder id.', { code: 'INVALID_REMINDER_ID' });
  }
  const salon = salonId(req);

  const { rows } = await query(
    `UPDATE message_reminders
       SET status = 'cancelled', updated_at = now()
     WHERE id = $1 AND salon_id = $2 AND status = 'pending'
     RETURNING *`,
    [reminderId, salon],
  );
  if (!rows[0]) {
    const { rows: any } = await query(
      'SELECT id FROM message_reminders WHERE id = $1 AND salon_id = $2',
      [reminderId, salon],
    );
    if (!any[0]) throw new ApiError(404, 'Reminder not found.', { code: 'REMINDER_NOT_FOUND' });
    throw new ApiError(409, 'Reminder cannot be cancelled.', { code: 'REMINDER_NOT_PENDING' });
  }
  res.json({ reminder: serializeReminder(rows[0]) });
}

/** POST /api/v1/messages/reminders/:id/send — send a reminder via the provider. */
async function sendReminder(req, res) {
  const reminderId = Number(req.params.id);
  if (!Number.isInteger(reminderId) || reminderId <= 0) {
    throw new ApiError(400, 'Invalid reminder id.', { code: 'INVALID_REMINDER_ID' });
  }
  const salon = salonId(req);

  const { rows } = await query(
    `SELECT r.*, c.phone, c.email
       FROM message_reminders r
       JOIN app_users c ON c.id = r.customer_id
      WHERE r.id = $1 AND r.salon_id = $2`,
    [reminderId, salon],
  );
  console.log('DEBUG sendReminder: reminderId=', reminderId, 'salon=', salon, 'rows=', rows.length, 'rows[0]=', rows[0] ? { id: rows[0].id, status: rows[0].status } : null);
  const reminder = rows[0];
  if (!reminder) throw new ApiError(404, 'Reminder not found.', { code: 'REMINDER_NOT_FOUND' });
  if (reminder.status !== 'pending') {
    throw new ApiError(409, 'Reminder cannot be sent.', { code: 'REMINDER_NOT_PENDING' });
  }

  // Channel eligibility: respect channel preference + promotional opt-out.
  const { rows: prefRows } = await query(
    'SELECT sms_enabled, email_enabled, whatsapp_enabled, promotional_opted_out FROM message_preferences WHERE salon_id = $1 AND customer_id = $2',
    [salon, reminder.customer_id],
  );
  const pref = prefRows[0];
  const channelEnabled = reminder.channel === 'sms' ? pref?.sms_enabled
    : reminder.channel === 'email' ? pref?.email_enabled : pref?.whatsapp_enabled;
  if (channelEnabled === false) {
    await query(
      `UPDATE message_reminders SET status = 'cancelled', updated_at = now() WHERE id = $1`,
      [reminderId],
    );
    throw new ApiError(409, `Customer has not enabled ${reminder.channel}.`, {
      code: 'CHANNEL_NOT_ENABLED',
    });
  }
  if (reminder.type === 'promotion' && pref && pref.promotional_opted_out) {
    await query(
      `UPDATE message_reminders SET status = 'cancelled', updated_at = now() WHERE id = $1`,
      [reminderId],
    );
    throw new ApiError(409, 'Customer has opted out of promotions.', {
      code: 'PROMOTIONAL_OPTED_OUT',
    });
  }

  const to = reminder.channel === 'sms' ? reminder.phone
    : reminder.channel === 'email' ? reminder.email : null;
  if (!to) {
    await query(
      `UPDATE message_reminders SET status = 'failed', failure_reason = $1, updated_at = now() WHERE id = $2`,
      [`No ${reminder.channel} address for customer`, reminderId],
    );
    throw new ApiError(409, `No ${reminder.channel} address for customer.`, {
      code: 'NO_CHANNEL_ADDRESS',
    });
  }

  // Send via the provider (fake in tests, real gateway in production).
  try {
    await messageProvider.send({
      channel: reminder.channel,
      to,
      subject: `SalonStudio - ${reminder.type.replace(/_/g, ' ')}`,
      text: reminder.content,
    });
    await query(
      `UPDATE message_reminders
         SET status = 'sent', sent_at = now(), delivered_at = now(), attempts = attempts + 1
       WHERE id = $1`,
      [reminderId],
    );
  } catch (err) {
    // Failed delivery never blocks billing: record the failure and return it.
    await query(
      `UPDATE message_reminders
         SET status = 'failed', failure_reason = $1, attempts = attempts + 1, updated_at = now()
       WHERE id = $2`,
      [err.message, reminderId],
    );
    throw new ApiError(409, 'Message delivery failed.', {
      code: 'MESSAGE_DELIVERY_FAILED',
      fieldErrors: { reminder: err.message },
    });
  }

  res.json({ reminder: serializeReminder({ ...reminder, status: 'sent' }) });
}

/**
 * T30 — cancel pending reminders for an appointment when the booking changes
 * (reschedule/cancel). Call from the appointment update path.
 */
async function cancelRemindersForAppointment(client, salon, appointmentId) {
  await client.query(
    `UPDATE message_reminders
       SET status = 'cancelled', updated_at = now()
     WHERE appointment_id = $1 AND salon_id = $2 AND status = 'pending'`,
    [appointmentId, salon],
  );
}

module.exports = { preferences, setPreferences, createReminder, listReminders, cancelReminder, sendReminder, cancelRemindersForAppointment };