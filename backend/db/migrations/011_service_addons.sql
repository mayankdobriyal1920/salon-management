-- 011_service_addons.sql — salon add-on services.
--
-- Add-ons follow the services pattern: tenant-scoped rows with pricing,
-- duration, an optional description and a single photo in Cloudflare R2.
-- `category` groups add-ons for the UI rail (Hair / Skin / Nail / Spa …).

CREATE TABLE IF NOT EXISTS service_addons (
  id               BIGSERIAL PRIMARY KEY,
  salon_id         BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name             TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  price            NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  duration_minutes INTEGER NOT NULL DEFAULT 15 CHECK (duration_minutes BETWEEN 1 AND 1440),
  description      TEXT CHECK (description IS NULL OR char_length(description) <= 250),
  category         TEXT NOT NULL DEFAULT '' CHECK (char_length(btrim(category)) BETWEEN 1 AND 40),
  is_active        BOOLEAN NOT NULL DEFAULT true,
  image_url        TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Add-on names are unique per salon, case-insensitively (same as services).
CREATE UNIQUE INDEX IF NOT EXISTS service_addons_salon_name_key
  ON service_addons (salon_id, lower(name));
CREATE INDEX IF NOT EXISTS service_addons_salon_id_idx ON service_addons (salon_id);

DROP TRIGGER IF EXISTS service_addons_set_updated_at ON service_addons;
CREATE TRIGGER service_addons_set_updated_at
  BEFORE UPDATE ON service_addons
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();