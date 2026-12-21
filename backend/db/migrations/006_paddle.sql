-- 006_paddle.sql — Paddle Billing wiring for paid plans.
-- `plans.paddle_price_id` maps a catalog price (pri_...) to a plan so the
-- webhook can tell which plan a completed transaction paid for.
-- `subscriptions` keeps Paddle ids for renewal/cancellation sync;
-- `paddle_webhook_events` makes webhook handling idempotent.

ALTER TABLE plans
  ADD COLUMN IF NOT EXISTS paddle_price_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS plans_paddle_price_key
  ON plans (paddle_price_id) WHERE paddle_price_id IS NOT NULL;

ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS paddle_transaction_id TEXT,
  ADD COLUMN IF NOT EXISTS paddle_subscription_id TEXT,
  ADD COLUMN IF NOT EXISTS paddle_price_id TEXT,
  ADD COLUMN IF NOT EXISTS payment_status TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_paddle_transaction_key
  ON subscriptions (paddle_transaction_id)
  WHERE paddle_transaction_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_paddle_subscription_key
  ON subscriptions (paddle_subscription_id)
  WHERE paddle_subscription_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS paddle_webhook_events (
  event_id    TEXT PRIMARY KEY,
  event_type  TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Set after successful handling; a retry with processed_at NULL is re-run.
  processed_at TIMESTAMPTZ
);
