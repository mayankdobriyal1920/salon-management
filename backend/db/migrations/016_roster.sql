-- 016_roster.sql — staff shift management and rota assignments.
--
-- Shifts and rules are salon-scoped. Each (staff, day) cell in the roster grid
-- is one assignment row; 'O' means a day off. Re-saving a cell upserts it.

CREATE TABLE IF NOT EXISTS roster_shifts (
  id          BIGSERIAL PRIMARY KEY,
  salon_id    BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name        TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  tag         TEXT NOT NULL CHECK (char_length(btrim(tag)) BETWEEN 1 AND 2),
  start_time  TIME NOT NULL,
  end_time    TIME NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  icon        TEXT NOT NULL DEFAULT 'clock' CHECK (icon IN ('sun', 'moon', 'clock')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS roster_shifts_salon_idx ON roster_shifts (salon_id);
CREATE UNIQUE INDEX IF NOT EXISTS roster_shifts_salon_tag_key
  ON roster_shifts (salon_id, lower(tag));

DROP TRIGGER IF EXISTS roster_shifts_set_updated_at ON roster_shifts;
CREATE TRIGGER roster_shifts_set_updated_at
  BEFORE UPDATE ON roster_shifts
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

CREATE TABLE IF NOT EXISTS roster_rules (
  salon_id        BIGINT PRIMARY KEY REFERENCES salons(id) ON DELETE CASCADE,
  break_duration  INTEGER NOT NULL DEFAULT 60 CHECK (break_duration BETWEEN 0 AND 480),
  check_in_grace  INTEGER NOT NULL DEFAULT 10 CHECK (check_in_grace BETWEEN 0 AND 120),
  check_out_grace INTEGER NOT NULL DEFAULT 10 CHECK (check_out_grace BETWEEN 0 AND 120),
  overtime_after  INTEGER NOT NULL DEFAULT 9 CHECK (overtime_after BETWEEN 1 AND 24),
  auto_assign     BOOLEAN NOT NULL DEFAULT true,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS roster_assignments (
  id         BIGSERIAL PRIMARY KEY,
  salon_id   BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  staff_id   BIGINT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  day        DATE NOT NULL,
  tag        TEXT NOT NULL CHECK (char_length(tag) BETWEEN 1 AND 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (salon_id, staff_id, day)
);
CREATE INDEX IF NOT EXISTS roster_assignments_salon_day_idx
  ON roster_assignments (salon_id, day);

DROP TRIGGER IF EXISTS roster_assignments_set_updated_at ON roster_assignments;
CREATE TRIGGER roster_assignments_set_updated_at
  BEFORE UPDATE ON roster_assignments
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();