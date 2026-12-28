-- 048_attendance_actions.sql — T27: one-tap attendance actions, leave,
-- authorised corrections and reassignment flags.
--
-- 1. Structured one-tap times alongside the existing free-text marks:
--    check-in, break start/end (with accumulated break minutes) and
--    check-out. The UNIQUE (salon, staff, day) row plus action guards make
--    duplicate check-ins impossible.
--
-- 2. Correction audit: authorised corrections (owner/admin) record who,
--    when and why — attendance history stays trustworthy.
--
-- 3. `staff_leave` — roster exceptions as date ranges. Leave (and an
--    active break) changes availability for NEW appointments: the booking
--    path refuses staff on leave/break. Existing appointments on affected
--    days are FLAGGED for reassignment, never silently cancelled.
--
-- 4. `appointments.flagged_for_reassignment` — set when availability is
--    removed under existing bookings.

ALTER TABLE attendance
  ADD COLUMN IF NOT EXISTS check_in_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS break_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS break_ended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS break_minutes INTEGER NOT NULL DEFAULT 0
    CHECK (break_minutes >= 0),
  ADD COLUMN IF NOT EXISTS check_out_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS corrected_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS corrected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS correction_reason TEXT
    CHECK (correction_reason IS NULL OR char_length(btrim(correction_reason)) BETWEEN 1 AND 300);

CREATE TABLE IF NOT EXISTS staff_leave (
  id         BIGSERIAL PRIMARY KEY,
  salon_id   BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  staff_id   BIGINT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date   DATE NOT NULL CHECK (end_date >= start_date),
  reason     TEXT CHECK (reason IS NULL OR char_length(btrim(reason)) <= 300),
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS staff_leave_salon_staff_idx
  ON staff_leave (salon_id, staff_id, start_date);

ALTER TABLE appointments
  ADD COLUMN IF NOT EXISTS flagged_for_reassignment BOOLEAN NOT NULL DEFAULT false;