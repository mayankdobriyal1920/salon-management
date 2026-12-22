-- 021_appointments.sql — appointments, customers (app_users) and resources.
--
-- app_users holds salon customers, looked up by phone in the appointment
-- form. appointments link a customer, a staff member and an optional resource
-- (chair/room). appointment_services snapshots each booked service and its
-- price for the chosen customer type (women/men/child).

CREATE TABLE IF NOT EXISTS app_users (
  id          BIGSERIAL PRIMARY KEY,
  salon_id    BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name        TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  phone       TEXT NOT NULL CHECK (char_length(btrim(phone)) BETWEEN 4 AND 20),
  email       TEXT,
  gender      TEXT,
  dob         DATE,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS app_users_salon_phone_key
  ON app_users (salon_id, phone);
CREATE INDEX IF NOT EXISTS app_users_salon_idx ON app_users (salon_id);

DROP TRIGGER IF EXISTS app_users_set_updated_at ON app_users;
CREATE TRIGGER app_users_set_updated_at
  BEFORE UPDATE ON app_users
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

-- Resources (chairs / rooms) for "staff selection with resource".
CREATE TABLE IF NOT EXISTS resources (
  id          BIGSERIAL PRIMARY KEY,
  salon_id    BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name        TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  kind        TEXT NOT NULL DEFAULT 'chair' CHECK (kind IN ('chair', 'room')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS resources_salon_idx ON resources (salon_id);

CREATE TABLE IF NOT EXISTS appointments (
  id                BIGSERIAL PRIMARY KEY,
  salon_id          BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  customer_id       BIGINT REFERENCES app_users(id) ON DELETE SET NULL,
  staff_id          BIGINT REFERENCES staff(id) ON DELETE SET NULL,
  resource_id       BIGINT REFERENCES resources(id) ON DELETE SET NULL,
  appointment_date  DATE NOT NULL,
  start_time        TIME NOT NULL,
  duration_minutes  INTEGER NOT NULL DEFAULT 30 CHECK (duration_minutes BETWEEN 5 AND 720),
  customer_type     TEXT NOT NULL DEFAULT 'women' CHECK (customer_type IN ('women', 'men', 'child')),
  status            TEXT NOT NULL DEFAULT 'confirmed'
                      CHECK (status IN ('confirmed', 'waiting', 'completed', 'cancelled', 'no-show')),
  total_price       NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_price >= 0),
  notes             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS appointments_salon_day_idx
  ON appointments (salon_id, appointment_date);

DROP TRIGGER IF EXISTS appointments_set_updated_at ON appointments;
CREATE TRIGGER appointments_set_updated_at
  BEFORE UPDATE ON appointments
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

CREATE TABLE IF NOT EXISTS appointment_services (
  id              BIGSERIAL PRIMARY KEY,
  appointment_id  BIGINT NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  service_id      BIGINT REFERENCES services(id) ON DELETE SET NULL,
  service_name    TEXT NOT NULL,
  price           NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  quantity        INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1)
);
CREATE INDEX IF NOT EXISTS appointment_services_appt_idx
  ON appointment_services (appointment_id);