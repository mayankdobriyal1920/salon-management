-- 002_auth.sql — tenant + identity tables for registration/login.
-- Registration creates one salon (tenant) and its owner user in a transaction.

CREATE TABLE IF NOT EXISTS salons (
  id         BIGSERIAL PRIMARY KEY,
  name       TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id                BIGSERIAL PRIMARY KEY,
  salon_id          BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  full_name         TEXT NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 120),
  email             TEXT NOT NULL,
  password_hash     TEXT NOT NULL,
  role              TEXT NOT NULL DEFAULT 'owner'
                      CHECK (role IN ('owner', 'admin', 'receptionist', 'staff', 'super_admin')),
  email_verified_at TIMESTAMPTZ,
  accepted_terms_at TIMESTAMPTZ,
  last_login_at     TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Emails are unique case-insensitively; login also normalizes to lowercase.
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_key ON users (lower(email));
CREATE INDEX IF NOT EXISTS users_salon_id_idx ON users (salon_id);

CREATE OR REPLACE FUNCTION salondesk_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS salons_set_updated_at ON salons;
CREATE TRIGGER salons_set_updated_at
  BEFORE UPDATE ON salons
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

DROP TRIGGER IF EXISTS users_set_updated_at ON users;
CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();
