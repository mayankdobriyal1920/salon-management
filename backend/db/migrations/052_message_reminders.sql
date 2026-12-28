-- 052_message_reminders.sql — T30: appointment reminders and promotions.
--
-- Reminders (appointment confirmation, reschedule link, contact, next-visit
-- reminder, receipt share) and promotions are sent via the customer's
-- preferred channel. Delivery outcome is tracked so failed delivery never
-- blocks billing, and opted-out promotions are never sent.
CREATE TABLE IF NOT EXISTS message_preferences (
  id                   BIGSERIAL PRIMARY KEY,
  salon_id             BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  customer_id          BIGINT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  sms_enabled          BOOLEAN NOT NULL DEFAULT true,
  email_enabled        BOOLEAN NOT NULL DEFAULT true,
  whatsapp_enabled     BOOLEAN NOT NULL DEFAULT false,
  promotional_opt_in   BOOLEAN NOT NULL DEFAULT false,
  promotional_opted_out BOOLEAN NOT NULL DEFAULT false,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (salon_id, customer_id)
);

CREATE TABLE IF NOT EXISTS message_reminders (
  id                BIGSERIAL PRIMARY KEY,
  salon_id          BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  customer_id       BIGINT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  appointment_id    BIGINT REFERENCES appointments(id) ON DELETE CASCADE,
  type              TEXT NOT NULL CHECK (type IN ('appointment_confirmation', 'reschedule_link', 'contact', 'next_visit_reminder', 'receipt_share', 'promotion')),
  channel           TEXT NOT NULL CHECK (channel IN ('sms', 'email', 'whatsapp')),
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'cancelled', 'suppressed')),
  scheduled_for     TIMESTAMPTZ NOT NULL,
  sent_at           TIMESTAMPTZ,
  delivered_at      TIMESTAMPTZ,
  failure_reason    TEXT,
  attempts          INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  content           TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS message_reminders_salon_status_idx
  ON message_reminders (salon_id, status, scheduled_for);
CREATE INDEX IF NOT EXISTS message_reminders_customer_idx
  ON message_reminders (customer_id);
CREATE INDEX IF NOT EXISTS message_reminders_appointment_idx
  ON message_reminders (appointment_id);