-- 044_inventory_usage_types.sql — T24: retail vs salon-use stock, pack
-- conversion, dual-unit counts and worker-attributed stock counts.
--
-- 1. `usage_type` — a bottle sold to a customer differs from shampoo a
--    stylist uses: sell | service | both.
--
-- 2. Content size (`content_quantity` + `content_unit`) enables the dual
--    count: a 500 ml bottle stocked as 2 units shows 1,000 ml. The pair
--    constraint forbids half-specified content — incompatible units cannot
--    be mixed or invented.
--
-- 3. `pack_size` — purchase-pack conversion (a pack of 12 counts as 12
--    base units). The purchase-receipt flow that consumes this lands with
--    T26; the data model and derived display land here.
--
-- 4. Movements record `stock_before` alongside `stock_after` and the
--    `created_by` worker, so a stock-count correction shows before, after,
--    reason and worker exactly as T24 requires. Existing movements are
--    backfilled with the derivable before-value.

ALTER TABLE inventory_products
  ADD COLUMN IF NOT EXISTS usage_type TEXT NOT NULL DEFAULT 'sell'
    CHECK (usage_type IN ('sell', 'service', 'both'));

ALTER TABLE inventory_products
  ADD COLUMN IF NOT EXISTS content_quantity NUMERIC(10,2)
    CHECK (content_quantity IS NULL OR content_quantity > 0),
  ADD COLUMN IF NOT EXISTS content_unit TEXT
    CHECK (content_unit IS NULL OR content_unit IN ('ml', 'l', 'g', 'kg')),
  ADD CONSTRAINT inventory_products_content_pair_check
    CHECK ((content_quantity IS NULL) = (content_unit IS NULL));

ALTER TABLE inventory_products
  ADD COLUMN IF NOT EXISTS pack_size INTEGER NOT NULL DEFAULT 1
    CHECK (pack_size >= 1);

ALTER TABLE inventory_movements
  ADD COLUMN IF NOT EXISTS stock_before INTEGER CHECK (stock_before >= 0),
  ADD COLUMN IF NOT EXISTS created_by BIGINT REFERENCES users(id) ON DELETE SET NULL;

-- Backfill: the before-value is derivable for every existing movement.
UPDATE inventory_movements
   SET stock_before = stock_after - change_amount
 WHERE stock_before IS NULL;