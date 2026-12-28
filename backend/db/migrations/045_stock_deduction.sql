-- 045_stock_deduction.sql — T25: deduct stock at the right moment.
--
-- 1. Bills gain PRODUCT lines (item_type 'product'): retail lines link to
--    completed sales; stock deducts exactly once when the bill becomes
--    final (never on holds).
--
-- 2. `inventory_movements.content_change` records PARTIAL content usage
--    (e.g. 20 ml of shampoo used by a service) alongside the whole-unit
--    `change_amount`. NULL on whole-unit movements. Remaining content is
--    derived: quantity × content_quantity − SUM(partial consumption) —
--    never stored, so it cannot drift.
--
-- 3. Movement types gain 'Wastage', 'Damage' and 'Return' so wastage,
--    damaged stock and returns are recorded separately from ordinary
--    adjustments (additive CHECK extension).
--
-- 4. `service_recipes` — optional per-service stock recipes (which product,
--    how much) consumed when a service is COMPLETED. Cancelled/no-show
--    appointments consume zero. Exactly-once is guarded by movement
--    references (APPT:{id}:{productId}) inside the completing transaction.

ALTER TABLE bill_items DROP CONSTRAINT IF EXISTS bill_items_item_type_check;
ALTER TABLE bill_items ADD CONSTRAINT bill_items_item_type_check
  CHECK (item_type IN ('service', 'addon', 'product'));

ALTER TABLE inventory_movements
  ADD COLUMN IF NOT EXISTS content_change NUMERIC(12,2);

ALTER TABLE inventory_movements DROP CONSTRAINT IF EXISTS inventory_movements_type_check;
ALTER TABLE inventory_movements ADD CONSTRAINT inventory_movements_type_check
  CHECK (type IN ('Stock In', 'Stock Out', 'Adjustment', 'Transfer',
                  'Wastage', 'Damage', 'Return'));

CREATE TABLE IF NOT EXISTS service_recipes (
  id         BIGSERIAL PRIMARY KEY,
  salon_id   BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  service_id BIGINT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES inventory_products(id) ON DELETE CASCADE,
  -- Amount in the product's content unit (ml/g/...) when the product has a
  -- content size; otherwise whole units (validated at the API).
  amount     NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  notes      TEXT CHECK (notes IS NULL OR char_length(btrim(notes)) <= 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (service_id, product_id)
);

CREATE INDEX IF NOT EXISTS service_recipes_salon_idx
  ON service_recipes (salon_id);
CREATE INDEX IF NOT EXISTS service_recipes_service_idx
  ON service_recipes (service_id);

DROP TRIGGER IF EXISTS service_recipes_set_updated_at ON service_recipes;
CREATE TRIGGER service_recipes_set_updated_at
  BEFORE UPDATE ON service_recipes
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();