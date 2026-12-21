-- 013_service_bundles.sql — service bundles (combo packages).
--
-- A bundle groups several salon services and sells them together at a
-- package price. The included services live in `service_bundle_items`;
-- bundle duration and the individual total are derived from those rows on
-- read, so they can never drift out of sync.

CREATE TABLE IF NOT EXISTS service_bundles (
  id          BIGSERIAL PRIMARY KEY,
  salon_id    BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name        TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  price       NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 250),
  is_active   BOOLEAN NOT NULL DEFAULT true,
  image_url   TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Bundle names are unique per salon, case-insensitively (same as services).
CREATE UNIQUE INDEX IF NOT EXISTS service_bundles_salon_name_key
  ON service_bundles (salon_id, lower(name));
CREATE INDEX IF NOT EXISTS service_bundles_salon_id_idx ON service_bundles (salon_id);

DROP TRIGGER IF EXISTS service_bundles_set_updated_at ON service_bundles;
CREATE TRIGGER service_bundles_set_updated_at
  BEFORE UPDATE ON service_bundles
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

-- Which services a bundle contains. Deleting a service removes it from any
-- bundle (the bundle itself survives); deleting a bundle removes its items.
CREATE TABLE IF NOT EXISTS service_bundle_items (
  id         BIGSERIAL PRIMARY KEY,
  bundle_id  BIGINT NOT NULL REFERENCES service_bundles(id) ON DELETE CASCADE,
  service_id BIGINT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  UNIQUE (bundle_id, service_id)
);

CREATE INDEX IF NOT EXISTS service_bundle_items_bundle_idx
  ON service_bundle_items (bundle_id);