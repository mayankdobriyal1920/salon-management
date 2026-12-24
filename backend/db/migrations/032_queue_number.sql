-- 032_queue_number.sql — optional queue number for walk-in bills (T11).
--
-- A walk-in guest can be given a queue number so the salon can call them
-- when their turn comes. The column is nullable so bills without a queue
-- number (direct billing, appointments) continue to work unchanged.

ALTER TABLE bills
  ADD COLUMN IF NOT EXISTS queue_number INTEGER;