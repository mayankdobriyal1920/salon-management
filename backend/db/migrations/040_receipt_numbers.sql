-- 040_receipt_numbers.sql — stable receipt numbers for issued sales (T20).
--
-- `salons.receipt_counter` is the per-salon sequence source. The number is
-- assigned atomically (single UPDATE ... RETURNING) when a bill becomes
-- final, formatted with the salon's invoice_prefix (e.g. SD-000123).
-- Uniqueness is per salon, so two salons using the same prefix never clash.
--
-- Existing bills keep receipt_number NULL: they were issued without one and
-- history is never renumbered.

ALTER TABLE salons
  ADD COLUMN IF NOT EXISTS receipt_counter INTEGER NOT NULL DEFAULT 0 CHECK (receipt_counter >= 0);

ALTER TABLE bills
  ADD COLUMN IF NOT EXISTS receipt_number TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS bills_salon_receipt_number_key
  ON bills (salon_id, receipt_number)
  WHERE receipt_number IS NOT NULL;