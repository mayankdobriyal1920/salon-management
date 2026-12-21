-- 006_staff.sql — staff members + staff↔services assignment.
--
-- One row per staff member, scoped to a salon. `permissions` and
-- `working_days` are simple text arrays (same style as salon_settings);
-- assigned services live in the staff_services join table so renames/deletes
-- of a service stay consistent. Profile photos are stored in Cloudflare R2
-- and only the public URL is kept here.

CREATE TABLE IF NOT EXISTS staff (
  id                     BIGSERIAL PRIMARY KEY,
  salon_id               BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name                   TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  employee_code          TEXT NOT NULL CHECK (char_length(btrim(employee_code)) BETWEEN 1 AND 25),
  country_code           TEXT NOT NULL DEFAULT '+91' CHECK (country_code ~ '^\+[0-9]{1,4}$'),
  phone                  TEXT NOT NULL CHECK (char_length(btrim(phone)) BETWEEN 4 AND 22),
  email                  TEXT CHECK (email IS NULL OR char_length(email) <= 254),
  gender                 TEXT NOT NULL CHECK (gender IN ('Female', 'Male', 'Non-binary', 'Prefer not to say')),
  dob                    DATE,
  joining_date           DATE NOT NULL,
  is_active              BOOLEAN NOT NULL DEFAULT true,
  staff_type             TEXT NOT NULL DEFAULT 'Full-time'
                           CHECK (staff_type IN ('Full-time', 'Part-time', 'Freelancer', 'Intern')),
  role                   TEXT NOT NULL CHECK (char_length(btrim(role)) BETWEEN 1 AND 60),
  permissions            TEXT[] NOT NULL DEFAULT '{}',
  shift                  TEXT CHECK (shift IS NULL OR char_length(btrim(shift)) BETWEEN 1 AND 60),
  working_days           TEXT[] NOT NULL DEFAULT '{}',
  commission_pct         NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (commission_pct BETWEEN 0 AND 100),
  product_commission_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (product_commission_pct BETWEEN 0 AND 100),
  sales_target           NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (sales_target >= 0),
  target_bonus           NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (target_bonus >= 0),
  -- Public R2 URL of the profile photo (bucket serves objects publicly).
  photo_url              TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Employee codes are unique per salon, case-insensitively.
CREATE UNIQUE INDEX IF NOT EXISTS staff_salon_employee_code_key
  ON staff (salon_id, lower(employee_code));
CREATE INDEX IF NOT EXISTS staff_salon_id_idx ON staff (salon_id);

CREATE TABLE IF NOT EXISTS staff_services (
  staff_id   BIGINT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  service_id BIGINT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  PRIMARY KEY (staff_id, service_id)
);
CREATE INDEX IF NOT EXISTS staff_services_service_id_idx ON staff_services (service_id);

DROP TRIGGER IF EXISTS staff_set_updated_at ON staff;
CREATE TRIGGER staff_set_updated_at
  BEFORE UPDATE ON staff
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();