-- 023_packages.sql — sellable service packages.
--
-- A package groups EXISTING salon services (with a session count each) and
-- sells them at a discounted package price with a validity in months.
-- `regular_price` is derived server-side from the included services, so it
-- can never drift from the catalog. Deleting a service removes it from any
-- package (the package itself survives); deleting a package removes its
-- items.

CREATE TABLE IF NOT EXISTS packages (
  id               BIGSERIAL PRIMARY KEY,
  salon_id         BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name             TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  package_code     TEXT NOT NULL CHECK (char_length(btrim(package_code)) BETWEEN 1 AND 24),
  description      TEXT CHECK (description IS NULL OR char_length(description) <= 250),
  category         TEXT NOT NULL DEFAULT 'Hair'
                       CHECK (char_length(btrim(category)) BETWEEN 1 AND 40),
  regular_price    NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (regular_price >= 0),
  price            NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  validity_months  INTEGER NOT NULL DEFAULT 3 CHECK (validity_months BETWEEN 1 AND 99),
  status           TEXT NOT NULL DEFAULT 'active'
                       CHECK (status IN ('active', 'draft', 'inactive')),
  image_url        TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Names and codes are unique per salon, case-insensitively.
CREATE UNIQUE INDEX IF NOT EXISTS packages_salon_name_key
  ON packages (salon_id, lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS packages_salon_code_key
  ON packages (salon_id, lower(package_code));
CREATE INDEX IF NOT EXISTS packages_salon_idx ON packages (salon_id);

DROP TRIGGER IF EXISTS packages_set_updated_at ON packages;
CREATE TRIGGER packages_set_updated_at
  BEFORE UPDATE ON packages
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

CREATE TABLE IF NOT EXISTS package_items (
  id          BIGSERIAL PRIMARY KEY,
  package_id  BIGINT NOT NULL REFERENCES packages(id) ON DELETE CASCADE,
  service_id  BIGINT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  sessions    INTEGER NOT NULL DEFAULT 1 CHECK (sessions BETWEEN 1 AND 99),
  UNIQUE (package_id, service_id)
);
CREATE INDEX IF NOT EXISTS package_items_package_idx ON package_items (package_id);