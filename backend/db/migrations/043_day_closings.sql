-- 043_day_closings.sql — T23: close the day with a cash count.
--
-- One row per salon per business day (UNIQUE salon+date — a repeated close
-- can never duplicate a day). The row freezes a SNAPSHOT of the computed
-- reconciliation at close time: opening cash, cash collections/refunds/
-- outflows, expected cash, counted cash, difference and the discrepancy
-- reason. Corrections landing later (refunds, cancels) are dated on their
-- own day and never rewrite a closed day — history stays traceable.
--
-- Reopening is an authorised, recorded action (reason + who + when);
-- re-closing bumps close_count so a day's revision history is visible.
--
-- The sales-side split (UPI/card totals, pending balance, customer dues,
-- outflow breakdown by entry type) is stored in `components` JSONB as
-- read-only reference — it never feeds the drawer maths.

CREATE TABLE IF NOT EXISTS day_closings (
  id                 BIGSERIAL PRIMARY KEY,
  salon_id           BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  closing_date       DATE NOT NULL,

  -- Drawer maths (the owner's one trustworthy figure).
  opening_cash       NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (opening_cash >= 0),
  cash_collections   NUMERIC(12,2) NOT NULL DEFAULT 0,
  cash_refunds       NUMERIC(12,2) NOT NULL DEFAULT 0,
  cash_outflows      NUMERIC(12,2) NOT NULL DEFAULT 0,
  expected_cash      NUMERIC(12,2) NOT NULL DEFAULT 0,
  counted_cash       NUMERIC(12,2) CHECK (counted_cash IS NULL OR counted_cash >= 0),
  difference         NUMERIC(12,2),
  discrepancy_reason TEXT CHECK (discrepancy_reason IS NULL
                      OR char_length(btrim(discrepancy_reason)) BETWEEN 1 AND 500),

  -- Frozen reference breakdown (billed total, UPI/card, pending, dues,
  -- outflows by entry type, refund count). Snapshot only.
  components         JSONB NOT NULL DEFAULT '{}'::jsonb,

  status             TEXT NOT NULL DEFAULT 'closed'
                       CHECK (status IN ('closed', 'reopened')),
  close_count        INTEGER NOT NULL DEFAULT 1 CHECK (close_count >= 1),
  first_closed_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_by          BIGINT REFERENCES users(id) ON DELETE SET NULL,
  reopened_at        TIMESTAMPTZ,
  reopened_by        BIGINT REFERENCES users(id) ON DELETE SET NULL,
  reopen_reason      TEXT CHECK (reopen_reason IS NULL
                      OR char_length(btrim(reopen_reason)) BETWEEN 1 AND 500),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS day_closings_salon_date_key
  ON day_closings (salon_id, closing_date);
CREATE INDEX IF NOT EXISTS day_closings_salon_date_desc_idx
  ON day_closings (salon_id, closing_date DESC);

DROP TRIGGER IF EXISTS day_closings_set_updated_at ON day_closings;
CREATE TRIGGER day_closings_set_updated_at
  BEFORE UPDATE ON day_closings
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();