-- 025_inventory.sql — salon product catalog + stock movement audit trail.
--
-- Products are the consumable/sellable inventory items of a salon. Every
-- stock change (opening stock, edit delta, manual adjustment) writes a row
-- to inventory_movements so the product details and inventory report show
-- a real history. Suppliers and purchase orders are added in the next step;
-- for now `supplier` stores the supplier name on the product.

CREATE TABLE IF NOT EXISTS inventory_products (
  id                BIGSERIAL PRIMARY KEY,
  salon_id          BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name              TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  sku               TEXT NOT NULL CHECK (char_length(btrim(sku)) BETWEEN 1 AND 40),
  barcode           TEXT CHECK (barcode IS NULL OR char_length(barcode) <= 50),
  category          TEXT NOT NULL
                      CHECK (category IN ('Hair Care', 'Skin Care', 'Salon Essentials', 'Waxing')),
  sub_category      TEXT,
  brand             TEXT NOT NULL CHECK (char_length(btrim(brand)) BETWEEN 1 AND 120),
  quantity          INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  unit              TEXT NOT NULL
                      CHECK (unit IN ('Bottle', 'Jar', 'Box', 'Pack', 'Tin', 'Piece', 'Tube')),
  reorder_level     INTEGER NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
  reorder_quantity  INTEGER NOT NULL DEFAULT 0 CHECK (reorder_quantity >= 0),
  unit_cost         NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  selling_price     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  tax_rate          TEXT NOT NULL DEFAULT '18% GST',
  expiry_date       DATE,
  supplier          TEXT,
  description       TEXT CHECK (description IS NULL OR char_length(description) <= 300),
  track_inventory   BOOLEAN NOT NULL DEFAULT true,
  expiry_applicable BOOLEAN NOT NULL DEFAULT true,
  shelf_life_days   INTEGER NOT NULL DEFAULT 0 CHECK (shelf_life_days >= 0),
  batch_tracking    BOOLEAN NOT NULL DEFAULT false,
  notes             TEXT CHECK (notes IS NULL OR char_length(notes) <= 300),
  image_url         TEXT,
  is_draft          BOOLEAN NOT NULL DEFAULT false,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- SKUs are unique per salon, case-insensitively.
CREATE UNIQUE INDEX IF NOT EXISTS inventory_products_salon_sku_key
  ON inventory_products (salon_id, lower(sku));
CREATE INDEX IF NOT EXISTS inventory_products_salon_idx ON inventory_products (salon_id);

DROP TRIGGER IF EXISTS inventory_products_set_updated_at ON inventory_products;
CREATE TRIGGER inventory_products_set_updated_at
  BEFORE UPDATE ON inventory_products
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

CREATE TABLE IF NOT EXISTS inventory_movements (
  id            BIGSERIAL PRIMARY KEY,
  salon_id      BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  product_id    BIGINT NOT NULL REFERENCES inventory_products(id) ON DELETE CASCADE,
  change_amount INTEGER NOT NULL,
  stock_after   INTEGER NOT NULL CHECK (stock_after >= 0),
  reason        TEXT NOT NULL,
  type          TEXT NOT NULL DEFAULT 'Adjustment'
                  CHECK (type IN ('Stock In', 'Stock Out', 'Adjustment', 'Transfer')),
  reference_no  TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS inventory_movements_salon_idx
  ON inventory_movements (salon_id, created_at DESC);
CREATE INDEX IF NOT EXISTS inventory_movements_product_idx
  ON inventory_movements (product_id, created_at DESC);