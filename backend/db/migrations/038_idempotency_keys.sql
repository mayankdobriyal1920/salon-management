-- 038_idempotency_keys.sql — idempotency keys for payment deduplication (T18).
--
-- Adds idempotency_key columns to bills and subscriptions tables so that
-- duplicate payment attempts are detected and rejected. Each payment
-- attempt includes a unique idempotency key; if a request with the same
-- key arrives again, the server returns the previous result instead of
-- processing again.
--
-- Also adds idempotency_key column to bill_payments for payment-level
-- idempotency.

-- Add idempotency_key to bills table
ALTER TABLE bills
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT UNIQUE;

-- Add idempotency_key to bill_payments table
ALTER TABLE bill_payments
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT UNIQUE;

-- Add idempotency_key to subscriptions table
ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT UNIQUE;

CREATE INDEX IF NOT EXISTS bills_idempotency_key_idx ON bills(idempotency_key);
CREATE INDEX IF NOT EXISTS bill_payments_idempotency_key_idx ON bill_payments(idempotency_key);
CREATE INDEX IF NOT EXISTS subscriptions_idempotency_key_idx ON subscriptions(idempotency_key);