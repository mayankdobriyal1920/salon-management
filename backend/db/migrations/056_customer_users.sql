-- 056_customer_users.sql — allow customer-type users in the users table.
--
-- Makes salon_id and password_hash nullable so customers (who don't own a
-- salon and authenticate via OTP) can register, adds a phone column, and
-- adds 'customer' to the allowed role CHECK constraint.

ALTER TABLE users
  ALTER COLUMN salon_id DROP NOT NULL,
  ALTER COLUMN password_hash DROP NOT NULL;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS phone TEXT;

-- PostgreSQL doesn't support ALTER CHECK directly, so drop and recreate.
ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('owner', 'admin', 'receptionist', 'staff', 'super_admin', 'customer'));

-- Indexes for fast customer lookups.
CREATE INDEX IF NOT EXISTS users_email_customer_idx
  ON users (lower(email)) WHERE role = 'customer';
CREATE INDEX IF NOT EXISTS users_phone_customer_idx
  ON users (phone) WHERE role = 'customer';
