-- 049_commission_pool.sql — T28: commission pool, reversals and idempotent payouts.
--
-- A commission pool caps the total commission a salon can pay out in a
-- period, so two stylists together can never receive more than the pool.
-- Reversals (refunds/returns) reduce earned commission proportionally.
-- Payouts carry an idempotency key so a retried payout never pays twice.

CREATE TABLE IF NOT EXISTS commission_pools (
  id           BIGSERIAL PRIMARY KEY,
  salon_id     BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  period       TEXT NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  status       TEXT NOT NULL DEFAULT 'open'
                 CHECK (status IN ('open', 'closed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (salon_id, period)
);

CREATE INDEX IF NOT EXISTS commission_pools_salon_period_idx
  ON commission_pools (salon_id, period);

DROP TRIGGER IF EXISTS commission_pools_set_updated_at ON commission_pools;
CREATE TRIGGER commission_pools_set_updated_at
  BEFORE UPDATE ON commission_pools
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

-- Commission reversals: a refund or return reduces earned commission.
-- Each reversal references the bill it reverses so the same reversal is
-- never applied twice.
CREATE TABLE IF NOT EXISTS commission_reversals (
  id             BIGSERIAL PRIMARY KEY,
  salon_id       BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  staff_id       BIGINT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  period         TEXT NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  amount         NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  commission_reduced NUMERIC(12,2) NOT NULL CHECK (commission_reduced >= 0),
  reason         TEXT CHECK (char_length(btrim(reason)) BETWEEN 1 AND 300),
  reference_type TEXT NOT NULL CHECK (reference_type IN ('bill', 'refund')),
  reference_id   BIGINT NOT NULL,
  created_by     BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS commission_reversals_salon_staff_idx
  ON commission_reversals (salon_id, staff_id, period);
CREATE INDEX IF NOT EXISTS commission_reversals_reference_idx
  ON commission_reversals (reference_type, reference_id);

-- Idempotency key on payouts: retries with the same key pay out once.
ALTER TABLE commission_payouts
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS commission_payouts_idempotency_key_idx
  ON commission_payouts (idempotency_key)
  WHERE idempotency_key IS NOT NULL;