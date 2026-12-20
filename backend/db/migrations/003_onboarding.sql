-- 003_onboarding.sql — salon profile, business settings and starter services.
-- All rows are scoped to the salon created at registration.

ALTER TABLE salons
  ADD COLUMN IF NOT EXISTS salon_type TEXT,
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS gst_type TEXT,
  ADD COLUMN IF NOT EXISTS country TEXT,
  ADD COLUMN IF NOT EXISTS state TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS pincode TEXT,
  ADD COLUMN IF NOT EXISTS business_email TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS opening_time TIME,
  ADD COLUMN IF NOT EXISTS closing_time TIME,
  ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN IF NOT EXISTS setup_completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS salon_settings (
  salon_id           BIGINT PRIMARY KEY REFERENCES salons(id) ON DELETE CASCADE,
  working_days       TEXT[] NOT NULL DEFAULT '{}',
  opening_time       TIME,
  closing_time       TIME,
  total_staff        INTEGER NOT NULL DEFAULT 0 CHECK (total_staff >= 0),
  service_chairs     INTEGER NOT NULL DEFAULT 0 CHECK (service_chairs >= 0),
  wash_stations      INTEGER NOT NULL DEFAULT 0 CHECK (wash_stations >= 0),
  service_rooms      INTEGER NOT NULL DEFAULT 0 CHECK (service_rooms >= 0),
  currency           CHAR(3) NOT NULL DEFAULT 'INR',
  invoice_prefix     TEXT NOT NULL DEFAULT 'SD',
  gst_billing        BOOLEAN NOT NULL DEFAULT false,
  inventory_tracking BOOLEAN NOT NULL DEFAULT false,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS services (
  id         BIGSERIAL PRIMARY KEY,
  salon_id   BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  is_active  BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS services_salon_name_key
  ON services (salon_id, lower(name));
CREATE INDEX IF NOT EXISTS services_salon_id_idx ON services (salon_id);

DROP TRIGGER IF EXISTS salon_settings_set_updated_at ON salon_settings;
CREATE TRIGGER salon_settings_set_updated_at
  BEFORE UPDATE ON salon_settings
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

DROP TRIGGER IF EXISTS services_set_updated_at ON services;
CREATE TRIGGER services_set_updated_at
  BEFORE UPDATE ON services
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();
