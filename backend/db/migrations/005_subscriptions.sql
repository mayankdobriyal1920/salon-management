-- 005_subscriptions.sql — plan catalog + per-salon subscriptions.
--
-- `plans` is the catalog (seeded below): code, price, billing cycle and a
-- JSONB feature-flag map used to gate modules per plan.
-- `subscriptions` links a salon to a plan for a bounded period; only one
-- subscription per salon may be 'active' at a time (history is kept).

CREATE TABLE IF NOT EXISTS plans (
  id              BIGSERIAL PRIMARY KEY,
  code            TEXT NOT NULL CHECK (char_length(btrim(code)) BETWEEN 1 AND 40),
  name            TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  price           NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  currency        CHAR(3) NOT NULL DEFAULT 'INR',
  billing_cycle   TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly')),
  duration_months INTEGER NOT NULL CHECK (duration_months BETWEEN 1 AND 60),
  -- Feature gates, e.g. {"inventory": false, "reports_analytics": false}
  features        JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active       BOOLEAN NOT NULL DEFAULT true,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Plan codes are unique case-insensitively (same convention as users.email).
CREATE UNIQUE INDEX IF NOT EXISTS plans_code_key ON plans (lower(code));

DROP TRIGGER IF EXISTS plans_set_updated_at ON plans;
CREATE TRIGGER plans_set_updated_at
  BEFORE UPDATE ON plans
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

CREATE TABLE IF NOT EXISTS subscriptions (
  id                BIGSERIAL PRIMARY KEY,
  salon_id          BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  plan_id           BIGINT NOT NULL REFERENCES plans(id) ON DELETE RESTRICT,
  status            TEXT NOT NULL DEFAULT 'active'
                      CHECK (status IN ('active', 'expired', 'cancelled')),
  starts_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at        TIMESTAMPTZ NOT NULL CHECK (expires_at > starts_at),
  auto_renew        BOOLEAN NOT NULL DEFAULT false,
  -- Price actually charged for this term; snapshot so catalog edits
  -- (or free-plan pricing changes) never rewrite purchase history.
  amount_paid       NUMERIC(10,2) CHECK (amount_paid IS NULL OR amount_paid >= 0),
  payment_reference TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS subscriptions_salon_id_idx ON subscriptions (salon_id);
-- Supports the "mark expired" job that scans active rows by expiry date.
CREATE INDEX IF NOT EXISTS subscriptions_active_expiry_idx
  ON subscriptions (expires_at) WHERE status = 'active';

-- Only one active subscription per salon; expired/cancelled rows are history.
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_one_active_per_salon_key
  ON subscriptions (salon_id) WHERE status = 'active';

DROP TRIGGER IF EXISTS subscriptions_set_updated_at ON subscriptions;
CREATE TRIGGER subscriptions_set_updated_at
  BEFORE UPDATE ON subscriptions
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

-- ---------------------------------------------------------------------------
-- Seed catalog. Feature keys mirror the app modules; the three gated features
-- (inventory, reports_analytics, marketing_dashboard) are only unlocked on
-- plans that include them.
--   free   — 1 month, everything unlocked
--   monthly— 1 month, ₹1999, excludes inventory / reports & analytics / marketing
--   yearly — 12 months, ₹2999, everything unlocked
-- ---------------------------------------------------------------------------
INSERT INTO plans (code, name, price, currency, billing_cycle, duration_months, features, sort_order)
VALUES
  ('free', 'Free', 0.00, 'INR', 'monthly', 1, '{
     "appointments": true,
     "billing": true,
     "customers": true,
     "dashboard": true,
     "services": true,
     "staff": true,
     "inventory": true,
     "reports_analytics": true,
     "marketing_dashboard": true
   }'::jsonb, 1),
  ('monthly', 'Monthly', 1999.00, 'INR', 'monthly', 1, '{
     "appointments": true,
     "billing": true,
     "customers": true,
     "dashboard": true,
     "services": true,
     "staff": true,
     "inventory": false,
     "reports_analytics": false,
     "marketing_dashboard": false
   }'::jsonb, 2),
  ('yearly', 'Yearly', 2999.00, 'INR', 'yearly', 12, '{
     "appointments": true,
     "billing": true,
     "customers": true,
     "dashboard": true,
     "services": true,
     "staff": true,
     "inventory": true,
     "reports_analytics": true,
     "marketing_dashboard": true
   }'::jsonb, 3)
ON CONFLICT (lower(code)) DO NOTHING;