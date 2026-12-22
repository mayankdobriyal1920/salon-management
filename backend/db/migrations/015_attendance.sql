-- 015_attendance.sql — daily staff attendance records.
--
-- One row per staff member per date; re-saving a day's mark upserts the row.
-- Times are stored as plain HH:MM AM/PM strings because the mark form accepts
-- free-text check-in/out values (same as the rest of the staff module).

CREATE TABLE IF NOT EXISTS attendance (
  id          BIGSERIAL PRIMARY KEY,
  salon_id    BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  staff_id    BIGINT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  day         DATE NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('present', 'late', 'leave', 'absent')),
  check_in    TEXT CHECK (check_in IS NULL OR char_length(check_in) <= 20),
  check_out   TEXT CHECK (check_out IS NULL OR char_length(check_out) <= 20),
  notes       TEXT CHECK (notes IS NULL OR char_length(notes) <= 250),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (salon_id, staff_id, day)
);

CREATE INDEX IF NOT EXISTS attendance_salon_day_idx ON attendance (salon_id, day);

DROP TRIGGER IF EXISTS attendance_set_updated_at ON attendance;
CREATE TRIGGER attendance_set_updated_at
  BEFORE UPDATE ON attendance
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();