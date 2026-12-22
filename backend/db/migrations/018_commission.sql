-- 018_commission.sql — commission plans, rules, earnings and payouts.

CREATE TABLE IF NOT EXISTS commission_plans (
  id          BIGSERIAL PRIMARY KEY,
  salon_id    BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name        TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  hint        TEXT NOT NULL DEFAULT '' CHECK (char_length(hint) <= 120),
  icon        TEXT NOT NULL DEFAULT 'service'
                CHECK (icon IN ('service', 'product', 'package', 'incentive')),
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS commission_plans_salon_name_key
  ON commission_plans (salon_id, lower(name));
CREATE INDEX IF NOT EXISTS commission_plans_salon_idx ON commission_plans (salon_id);

DROP TRIGGER IF EXISTS commission_plans_set_updated_at ON commission_plans;
CREATE TRIGGER commission_plans_set_updated_at
  BEFORE UPDATE ON commission_plans
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

-- One rule set per plan: type/apply-to/rate/tiering + tier table as JSON.
CREATE TABLE IF NOT EXISTS commission_rules (
  id         BIGSERIAL PRIMARY KEY,
  salon_id   BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  plan_id    BIGINT NOT NULL REFERENCES commission_plans(id) ON DELETE CASCADE,
  is_active  BOOLEAN NOT NULL DEFAULT true,
  type       TEXT NOT NULL DEFAULT 'percentage_service'
               CHECK (type IN ('percentage_service', 'flat_amount', 'percentage_product')),
  apply_to   TEXT NOT NULL DEFAULT 'services_all'
               CHECK (apply_to IN ('services_all', 'services_selected', 'products')),
  rate       NUMERIC(6,2) NOT NULL DEFAULT 10 CHECK (rate >= 0 AND rate <= 100),
  tiered     BOOLEAN NOT NULL DEFAULT false,
  tiers      JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (salon_id, plan_id)
);

-- One earnings row per staff member per period (month).
CREATE TABLE IF NOT EXISTS commission_earnings (
  id         BIGSERIAL PRIMARY KEY,
  salon_id   BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  staff_id   BIGINT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  period     TEXT NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  services   NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (services >= 0),
  products   NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (products >= 0),
  packages   NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (packages >= 0),
  commission NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (commission >= 0),
  incentive  NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (incentive >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (salon_id, staff_id, period)
);
CREATE INDEX IF NOT EXISTS commission_earnings_salon_period_idx
  ON commission_earnings (salon_id, period);

DROP TRIGGER IF EXISTS commission_earnings_set_updated_at ON commission_earnings;
CREATE TRIGGER commission_earnings_set_updated_at
  BEFORE UPDATE ON commission_earnings
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

-- Monthly sales target per salon/period.
CREATE TABLE IF NOT EXISTS commission_targets (
  salon_id   BIGINT PRIMARY KEY REFERENCES salons(id) ON DELETE CASCADE,
  period     TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM'),
  target     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (target >= 0),
  achieved   NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (achieved >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS commission_payouts (
  id         BIGSERIAL PRIMARY KEY,
  salon_id   BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  day        DATE NOT NULL,
  label      TEXT NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 120),
  amount     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS commission_activity (
  id         BIGSERIAL PRIMARY KEY,
  salon_id   BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  message    TEXT NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);