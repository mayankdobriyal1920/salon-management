-- 051_customer_packages_timestamps.sql — T29: add created_at/updated_at to
-- customer_packages for consistency with the rest of the schema.
ALTER TABLE customer_packages
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();