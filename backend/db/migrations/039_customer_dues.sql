-- 039_customer_dues.sql — advance payments and customer dues tracking (T19).
--
-- Owners need to know who still owes money. Additive, backward-compatible:
--
-- 1. `bills.customer_id` — optional link from a bill to an identified
--    customer (app_users). Nullable: guest/walk-in bills stay unlinkable,
--    exactly as before. Deleting a customer keeps the bill history.
--
-- 2. `customer_dues` — per-customer ledger of advances and collected
--    payments. Balances are DERIVED from this ledger plus final bills,
--    never stored, so they can never drift:
--      net = SUM(advances) + SUM(payments) - SUM(final bill totals)
--      net < 0  → amountDue  = -net   (customer owes the salon)
--      net > 0  → advanceBalance = net (customer has prepaid credit)
--    A bill's total is counted once, here; recording a payment never
--    re-counts the sale.

ALTER TABLE bills
  ADD COLUMN IF NOT EXISTS customer_id BIGINT REFERENCES app_users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS bills_customer_idx
  ON bills (customer_id) WHERE customer_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS customer_dues (
  id          BIGSERIAL PRIMARY KEY,
  salon_id    BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  customer_id BIGINT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  -- Optional link to the bill this entry settles or relates to.
  bill_id     BIGINT REFERENCES bills(id) ON DELETE SET NULL,
  -- advance: money prepaid by the customer (salon credit).
  -- payment: money collected against dues/bills.
  type        TEXT NOT NULL CHECK (type IN ('advance', 'payment')),
  amount      NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  -- Optional cash/card/upi tag for the collected money.
  method      TEXT CHECK (method IN ('cash', 'card', 'upi')),
  description TEXT CHECK (description IS NULL OR char_length(btrim(description)) <= 500),
  created_by  BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS customer_dues_customer_idx
  ON customer_dues (customer_id, created_at);
CREATE INDEX IF NOT EXISTS customer_dues_salon_idx
  ON customer_dues (salon_id);