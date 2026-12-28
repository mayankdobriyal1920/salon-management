-- 042_expense_corrections.sql — T22: expense classification + correction-based undo.
--
-- 1. `entry_type` separates true expenses from other money-out events that
--    must NOT pollute expense classification/reports:
--      expense          — ordinary salon expense (default; existing rows)
--      cash_withdrawal  — cash taken from the drawer for any purpose
--      staff_advance    — money advanced to a staff member
--      supplier_payment — payment towards a purchase order (linked below);
--                         recording it here never double-counts an expense
--
-- 2. Correction-based undo: mistakes are CANCELLED with a recorded reason
--    and actor, never silently deleted — day-end reconciliation (T23) and
--    audit history depend on the trail. `status` gains 'cancelled';
--    cancelled rows stay visible but leave all totals.
--
-- 3. `purchase_order_id` links a supplier payment to its PO so the payment
--    entered from a purchase is counted exactly once (the PO-side flow that
--    enforces single recording lands with T26).

ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS entry_type TEXT NOT NULL DEFAULT 'expense'
    CHECK (entry_type IN ('expense', 'cash_withdrawal', 'staff_advance', 'supplier_payment'));

ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS correction_reason TEXT
    CHECK (correction_reason IS NULL OR char_length(btrim(correction_reason)) BETWEEN 1 AND 500);

ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS purchase_order_id BIGINT REFERENCES purchase_orders(id) ON DELETE SET NULL;

-- Extend the status enum additively ('cancelled' is new; existing values untouched).
ALTER TABLE expenses DROP CONSTRAINT IF EXISTS expenses_status_check;
ALTER TABLE expenses ADD CONSTRAINT expenses_status_check
  CHECK (status IN ('paid', 'pending', 'overdue', 'cancelled'));

CREATE INDEX IF NOT EXISTS expenses_salon_entry_type_idx
  ON expenses (salon_id, entry_type);