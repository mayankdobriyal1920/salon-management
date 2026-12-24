-- 033_queue_chair_bill.sql — add in-service and ready-to-pay statuses (T12).
--
-- Extends the appointment status enum so a visit can flow:
--   confirmed → waiting → in-service → ready-to-pay → completed
-- with cancelled/no-show as terminal states that create no charge.

ALTER TABLE appointments
  DROP CONSTRAINT IF EXISTS appointments_status_check;

ALTER TABLE appointments
  ADD CONSTRAINT appointments_status_check
    CHECK (status IN ('confirmed', 'waiting', 'in-service', 'ready-to-pay', 'completed', 'cancelled', 'no-show'));