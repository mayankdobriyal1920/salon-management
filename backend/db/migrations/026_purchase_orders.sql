-- 026_purchase_orders.sql — multi-item purchase orders and their line items.
--
-- Totals are derived by the API from live product costs + 18% GST. Receiving
-- a PO increments inventory_products.quantity and writes inventory_movements
-- rows atomically. Suppliers are stored as names for now (supplier records
-- are wired in the following step).

CREATE TABLE IF NOT EXISTS purchase_orders (
  id               BIGSERIAL PRIMARY KEY,
  salon_id         BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  po_number        TEXT NOT NULL CHECK (char_length(btrim(po_number)) BETWEEN 1 AND 24),
  po_date          DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_date    DATE NOT NULL,
  supplier         TEXT NOT NULL CHECK (char_length(btrim(supplier)) BETWEEN 1 AND 120),
  billing_location TEXT NOT NULL DEFAULT 'Main Branch, Pune',
  status           TEXT NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('draft', 'pending', 'partially_received', 'completed', 'cancelled')),
  payment_terms    TEXT NOT NULL DEFAULT 'Net 30 Days',
  delivery_method  TEXT NOT NULL DEFAULT 'Standard Delivery',
  notes            TEXT CHECK (notes IS NULL OR char_length(notes) <= 300),
  sub_total        NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (sub_total >= 0),
  tax_amount       NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- PO numbers are unique per salon, case-insensitively.
CREATE UNIQUE INDEX IF NOT EXISTS purchase_orders_salon_number_key
  ON purchase_orders (salon_id, lower(po_number));
CREATE INDEX IF NOT EXISTS purchase_orders_salon_idx
  ON purchase_orders (salon_id, created_at DESC);

DROP TRIGGER IF EXISTS purchase_orders_set_updated_at ON purchase_orders;
CREATE TRIGGER purchase_orders_set_updated_at
  BEFORE UPDATE ON purchase_orders
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id                BIGSERIAL PRIMARY KEY,
  purchase_order_id BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  product_id        BIGINT NOT NULL REFERENCES inventory_products(id) ON DELETE RESTRICT,
  -- Snapshot of the catalog at order time so edits to a product do not rewrite history.
  product_name      TEXT NOT NULL,
  sku               TEXT NOT NULL,
  barcode           TEXT,
  unit              TEXT NOT NULL,
  quantity          INTEGER NOT NULL CHECK (quantity > 0),
  received_quantity INTEGER NOT NULL DEFAULT 0
                      CHECK (received_quantity >= 0 AND received_quantity <= quantity),
  unit_price        NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  total_price       NUMERIC(12,2) NOT NULL CHECK (total_price >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS purchase_order_items_order_product_key
  ON purchase_order_items (purchase_order_id, product_id);
CREATE INDEX IF NOT EXISTS purchase_order_items_order_idx
  ON purchase_order_items (purchase_order_id);