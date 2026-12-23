-- 029_settings.sql — extended salon settings and preferences.
--
-- Profile/business columns already live on `salons` and `salon_settings`
-- (from 003_onboarding.sql). This adds salon branding/logo + GSTIN and a
-- dedicated preferences table for billing defaults and notification toggles.

ALTER TABLE salons
  ADD COLUMN IF NOT EXISTS logo_url TEXT,
  ADD COLUMN IF NOT EXISTS gstin TEXT CHECK (gstin IS NULL OR char_length(gstin) <= 20);

CREATE TABLE IF NOT EXISTS salon_preferences (
  salon_id                   BIGINT PRIMARY KEY REFERENCES salons(id) ON DELETE CASCADE,
  default_tax_rate           TEXT NOT NULL DEFAULT '18% GST',
  invoice_terms              TEXT CHECK (invoice_terms IS NULL OR char_length(invoice_terms) <= 500),
  receipt_footer             TEXT CHECK (receipt_footer IS NULL OR char_length(receipt_footer) <= 300),
  email_appointment_reminders BOOLEAN NOT NULL DEFAULT true,
  sms_appointment_reminders   BOOLEAN NOT NULL DEFAULT false,
  email_otp_delivery          BOOLEAN NOT NULL DEFAULT true,
  low_stock_alerts            BOOLEAN NOT NULL DEFAULT true,
  expiry_alerts               BOOLEAN NOT NULL DEFAULT true,
  payment_reminders           BOOLEAN NOT NULL DEFAULT true,
  marketing_emails            BOOLEAN NOT NULL DEFAULT false,
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                 TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS salon_preferences_set_updated_at ON salon_preferences;
CREATE TRIGGER salon_preferences_set_updated_at
  BEFORE UPDATE ON salon_preferences
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();