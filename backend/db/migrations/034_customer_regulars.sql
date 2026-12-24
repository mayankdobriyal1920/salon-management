-- 034_customer_regulars.sql — track last service/stylist per customer (T14).
--
-- Add columns to app_users so frontends can show "last service" and "last
-- stylist" at a glance when a customer walks in, enabling fast repeat visits.
-- Values are updated automatically by the appointment create/update paths
-- whenever a service-based appointment is completed.

ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS last_service_date DATE,
  ADD COLUMN IF NOT EXISTS last_service_name TEXT,
  ADD COLUMN IF NOT EXISTS last_staff_id BIGINT REFERENCES staff(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS last_staff_name TEXT;

CREATE INDEX IF NOT EXISTS app_users_last_service_date_idx
  ON app_users (last_service_date) WHERE last_service_date IS NOT NULL;