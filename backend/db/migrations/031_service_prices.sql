-- 031_service_prices.sql — add editable price to services (T07).
--
-- Services created during onboarding now carry a price so the salon owner can
-- set prices at setup time. Existing services keep NULL price (backward
-- compatible); the price can be edited later through service management.

ALTER TABLE services
  ADD COLUMN IF NOT EXISTS price NUMERIC(10,2) NOT NULL DEFAULT 0
    CHECK (price >= 0);