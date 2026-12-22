-- 024_offers.sql — salon promotional offers.
--
-- An offer grants a benefit (percentage / flat / combo / buy-get) on services
-- of one category inside a validity window, with audience targeting and
-- display settings. `redemptions` / `revenue` are counters future booking &
-- billing integrations increment. The status shown in the UI
-- (Active / Scheduled / Expired / Draft) is derived from `status` + dates by
-- the API, so only the stored 'active' | 'draft' states live here.

CREATE TABLE IF NOT EXISTS offers (
  id                    BIGSERIAL PRIMARY KEY,
  salon_id              BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name                  TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 85),
  offer_code            TEXT NOT NULL CHECK (char_length(btrim(offer_code)) BETWEEN 1 AND 24),
  description           TEXT CHECK (description IS NULL OR char_length(description) <= 200),
  offer_type            TEXT NOT NULL
                          CHECK (offer_type IN ('Discount', 'Combo', 'Seasonal', 'Festive', 'New Customer', 'Loyalty')),
  service_category      TEXT NOT NULL DEFAULT 'Hair'
                          CHECK (service_category IN ('Hair', 'Skin', 'Nails', 'Grooming', 'Bridal')),
  benefit_type          TEXT NOT NULL
                          CHECK (benefit_type IN ('percentage', 'flat', 'combo', 'buy-get')),
  benefit_value         NUMERIC(12,2) NOT NULL CHECK (benefit_value > 0),
  apply_to_all_services BOOLEAN NOT NULL DEFAULT true,
  start_date            DATE NOT NULL,
  end_date              DATE NOT NULL CHECK (end_date >= start_date),
  -- NULL means "no limit" (the UI's "No limit" option).
  redemption_limit      INTEGER CHECK (redemption_limit IS NULL OR redemption_limit > 0),
  per_customer_limit    INTEGER NOT NULL DEFAULT 1 CHECK (per_customer_limit BETWEEN 1 AND 99),
  audience              TEXT NOT NULL DEFAULT 'all'
                          CHECK (audience IN ('all', 'new', 'existing')),
  show_online_booking   BOOLEAN NOT NULL DEFAULT true,
  show_pos_billing      BOOLEAN NOT NULL DEFAULT true,
  schedule_for_later    BOOLEAN NOT NULL DEFAULT false,
  status                TEXT NOT NULL DEFAULT 'active'
                          CHECK (status IN ('active', 'draft')),
  is_featured           BOOLEAN NOT NULL DEFAULT false,
  redemptions           INTEGER NOT NULL DEFAULT 0 CHECK (redemptions >= 0),
  revenue               NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (revenue >= 0),
  image_url             TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Offer codes are unique per salon, case-insensitively.
CREATE UNIQUE INDEX IF NOT EXISTS offers_salon_code_key
  ON offers (salon_id, lower(offer_code));
CREATE INDEX IF NOT EXISTS offers_salon_idx ON offers (salon_id);

DROP TRIGGER IF EXISTS offers_set_updated_at ON offers;
CREATE TRIGGER offers_set_updated_at
  BEFORE UPDATE ON offers
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();