-- 041_bill_refunds.sql — linked refunds for issued sales (T21).
--
-- Deleting a paid invoice must never break the owner's records. Drafts are
-- still discarded via DELETE; issued (final) bills are corrected through
-- this refund ledger instead:
--
--   pending   — requested, awaits owner resolution (reserved against the
--               bill's refundable amount so two requests cannot over-commit)
--   completed — money actually returned; counts toward the refunded total
--   rejected  — declined; changes nothing
--
-- Refunded totals are DERIVED from completed rows (never stored on the
-- bill), so history stays consistent and net sales = total - refunded.

CREATE TABLE IF NOT EXISTS bill_refunds (
  id              BIGSERIAL PRIMARY KEY,
  salon_id        BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  bill_id         BIGINT NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  amount          NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  reason          TEXT NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 500),
  -- Method the money is returned through (optional until captured).
  method          TEXT CHECK (method IN ('cash', 'card', 'upi')),
  status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'completed', 'rejected')),
  requested_by    BIGINT REFERENCES users(id) ON DELETE SET NULL,
  resolved_by     BIGINT REFERENCES users(id) ON DELETE SET NULL,
  resolution_note TEXT CHECK (resolution_note IS NULL OR char_length(btrim(resolution_note)) <= 500),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at     TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS bill_refunds_bill_idx
  ON bill_refunds (bill_id, created_at);
-- Supports the "pending refunds remain visible" owner view.
CREATE INDEX IF NOT EXISTS bill_refunds_pending_idx
  ON bill_refunds (salon_id, created_at) WHERE status = 'pending';