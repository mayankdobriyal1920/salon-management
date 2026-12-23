-- 028_expenses.sql — salon expenses and payments.
--
-- Tracks every outgoing payment with category, payee, payment method and
-- paid/pending/overdue status. Expense numbers (EXP-####) are unique per salon.

CREATE TABLE IF NOT EXISTS expenses (
  id              BIGSERIAL PRIMARY KEY,
  salon_id        BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  expense_number  TEXT NOT NULL CHECK (char_length(btrim(expense_number)) BETWEEN 1 AND 24),
  title           TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  category        TEXT NOT NULL
                    CHECK (category IN (
                      'Rent', 'Utilities', 'Staff Salaries', 'Inventory Purchase',
                      'Marketing & Ads', 'Salon Supplies', 'Maintenance',
                      'Equipment', 'Transport', 'Other'
                    )),
  amount          NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  expense_date    DATE NOT NULL,
  payment_method  TEXT NOT NULL DEFAULT 'UPI'
                    CHECK (payment_method IN ('Cash', 'UPI', 'Card', 'Bank Transfer', 'Cheque')),
  status          TEXT NOT NULL DEFAULT 'paid'
                    CHECK (status IN ('paid', 'pending', 'overdue')),
  vendor          TEXT CHECK (vendor IS NULL OR char_length(vendor) <= 120),
  reference_no    TEXT CHECK (reference_no IS NULL OR char_length(reference_no) <= 60),
  notes           TEXT CHECK (notes IS NULL OR char_length(notes) <= 300),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS expenses_salon_number_key
  ON expenses (salon_id, lower(expense_number));
CREATE INDEX IF NOT EXISTS expenses_salon_date_idx
  ON expenses (salon_id, expense_date DESC);

DROP TRIGGER IF EXISTS expenses_set_updated_at ON expenses;
CREATE TRIGGER expenses_set_updated_at
  BEFORE UPDATE ON expenses
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();