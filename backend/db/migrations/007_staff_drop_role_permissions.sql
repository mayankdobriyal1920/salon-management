-- 007_staff_drop_role_permissions.sql — staff members have no roles or
-- permissions: there is a single salon login (the owner), so per-staff
-- access control does not exist. Drops the columns added in 006.

ALTER TABLE staff
  DROP COLUMN IF EXISTS role,
  DROP COLUMN IF EXISTS permissions;