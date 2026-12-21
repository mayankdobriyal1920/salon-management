-- 009_service_category_prices.sql — optional per-category prices for services.
--
-- One service can carry different prices for Women / Men / Child. Only the
-- categories that are actually set are stored here, e.g.
-- {"women": 699, "men": 499}; categories that are absent fall back to the
-- service's base `price` column.

ALTER TABLE services
  ADD COLUMN IF NOT EXISTS category_prices JSONB NOT NULL DEFAULT '{}'::jsonb;