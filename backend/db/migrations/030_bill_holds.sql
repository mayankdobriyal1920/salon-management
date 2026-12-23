-- 030_bill_holds.sql — held (draft) bills for the billing POS (T02).
--
-- A held bill is an ordinary bills row with status='draft'. Resuming
-- (finalizing) atomically flips that same row to status='final', so a
-- double resume can never create a second sale. The migration is purely
-- additive: every existing bill becomes 'final', preserving current
-- behaviour and history.

ALTER TABLE bills
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'final'
    CHECK (status IN ('draft', 'final'));

-- Supports the held-bills listing; only drafts are indexed.
CREATE INDEX IF NOT EXISTS bills_held_idx ON bills (salon_id, created_at)
  WHERE status = 'draft';