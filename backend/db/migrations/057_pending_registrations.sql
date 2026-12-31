-- 057_pending_registrations.sql — store registration details only until email OTP is verified.
--
-- Salon owner and customer signups create a pending row (with hashed OTP)
-- instead of inserting into salons/users before the email code is confirmed.
-- On successful verify-otp the real salon/user is created atomically.

CREATE TABLE IF NOT EXISTS pending_registrations (
  id                BIGSERIAL PRIMARY KEY,
  role              TEXT NOT NULL CHECK (role IN ('owner', 'customer')),
  full_name         TEXT NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 120),
  salon_name        TEXT,
  email             TEXT NOT NULL,
  phone             TEXT,
  password_hash     TEXT,
  accepted_terms_at TIMESTAMPTZ,
  address           TEXT,
  city              TEXT,
  state             TEXT,
  pincode           TEXT,
  latitude          NUMERIC(10,7),
  longitude         NUMERIC(11,7),
  otp_hash          TEXT NOT NULL,
  otp_expires_at    TIMESTAMPTZ NOT NULL,
  attempts          INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_otp_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS pending_registrations_email_key
  ON pending_registrations (lower(email));
CREATE INDEX IF NOT EXISTS pending_registrations_expires_idx
  ON pending_registrations (otp_expires_at);
