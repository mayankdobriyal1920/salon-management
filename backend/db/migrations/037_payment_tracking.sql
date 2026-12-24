-- 037_payment_tracking.sql — payment status, change due, and split payments (T17).
--
-- Adds payment tracking fields to bills and a payments table for split/multi-method payments.
--
-- Bills table additions:
--   payment_status: pending | confirmed | failed | refunded
--   change_due: change returned to customer for cash payments
--
-- New table: bill_payments — one row per payment method per bill (split payments).
--   method: cash | card | upi
--   amount: amount paid via this method
--   status: pending | confirmed | failed | refunded
--   reference: external reference (UPI transaction ID, card auth code, etc.)
--   paid_at: when payment was confirmed

ALTER TABLE bills
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'confirmed', 'failed', 'refunded')),
  ADD COLUMN IF NOT EXISTS change_due NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (change_due >= 0);

CREATE TABLE IF NOT EXISTS bill_payments (
  id              BIGSERIAL PRIMARY KEY,
  bill_id         BIGINT NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  method          TEXT NOT NULL CHECK (method IN ('cash', 'card', 'upi')),
  amount          NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  status          TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'confirmed', 'failed', 'refunded')),
  reference       TEXT,
  paid_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bill_payments_bill_id_idx ON bill_payments(bill_id);
CREATE INDEX IF NOT EXISTS bill_payments_method_idx ON bill_payments(method);
CREATE INDEX IF NOT EXISTS bill_payments_status_idx ON bill_payments(status);

DROP TRIGGER IF EXISTS bill_payments_set_updated_at ON bill_payments;
CREATE TRIGGER bill_payments_set_updated_at
  BEFORE UPDATE ON bill_payments
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();