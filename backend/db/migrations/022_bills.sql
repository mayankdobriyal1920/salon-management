-- 022_bills.sql — bills (billing records) and their line items.
--
-- Bills are record-only: payment is collected outside the platform and
-- `payment_method` just records how the customer paid (cash/card/upi).
-- `bill_items` snapshot each line's name and price at bill time, so later
-- catalog changes never rewrite history.

CREATE TABLE IF NOT EXISTS bills (
  id              BIGSERIAL PRIMARY KEY,
  salon_id        BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  customer_name   TEXT CHECK (customer_name IS NULL OR char_length(btrim(customer_name)) BETWEEN 1 AND 120),
  customer_phone  TEXT CHECK (customer_phone IS NULL OR char_length(btrim(customer_phone)) BETWEEN 4 AND 20),
  bill_date       DATE NOT NULL DEFAULT CURRENT_DATE,
  customer_type   TEXT NOT NULL DEFAULT 'women' CHECK (customer_type IN ('women', 'men', 'child')),
  payment_method  TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'card', 'upi')),
  subtotal        NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount        NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total           NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bills_salon_day_idx ON bills (salon_id, bill_date);

DROP TRIGGER IF EXISTS bills_set_updated_at ON bills;
CREATE TRIGGER bills_set_updated_at
  BEFORE UPDATE ON bills
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

CREATE TABLE IF NOT EXISTS bill_items (
  id          BIGSERIAL PRIMARY KEY,
  bill_id     BIGINT NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  item_type   TEXT NOT NULL CHECK (item_type IN ('service', 'addon')),
  item_id     BIGINT,
  name        TEXT NOT NULL,
  price       NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  quantity    INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1)
);
CREATE INDEX IF NOT EXISTS bill_items_bill_idx ON bill_items (bill_id);