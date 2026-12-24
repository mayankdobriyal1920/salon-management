-- 036_bill_tax.sql — add tax columns to bills and bill_items (T16).
--
-- Adds tax_amount to both bills and bill_items so every line item and the
-- bill total carry their tax breakdown. Tax mode (inclusive/exclusive/disabled)
-- is derived from the salon's default_tax_rate preference at bill time.
--
-- All monetary columns remain NUMERIC(12,2) — PostgreSQL numeric is exact,
-- not floating point, so paise-level accuracy is preserved without floating
-- point drift.

-- Add tax_amount to bills table
ALTER TABLE bills
  ADD COLUMN IF NOT EXISTS tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0 AND tax_rate <= 100);

-- Add tax_amount to bill_items so each line carries its own tax
ALTER TABLE bill_items
  ADD COLUMN IF NOT EXISTS tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0);