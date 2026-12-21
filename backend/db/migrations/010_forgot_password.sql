-- 010_forgot_password.sql — password reset via email OTP.
--
-- Reuses the email_otps table; the new `purpose` column distinguishes password
-- reset codes from email verification codes. A code is single-use (consumed
-- when the password is reset) and expires after OTP_EXPIRES_MINUTES.

ALTER TABLE email_otps
  ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'email_verification'
                    CHECK (purpose IN ('email_verification', 'password_reset'));

CREATE INDEX IF NOT EXISTS email_otps_purpose_recent_idx
  ON email_otps (email, purpose, created_at DESC);

-- Password reset codes consumed after a successful reset are marked so they
-- cannot be reused.
CREATE INDEX IF NOT EXISTS email_otps_unconsumed_idx
  ON email_otps (user_id, purpose) WHERE consumed_at IS NULL;

COMMENT ON COLUMN email_otps.purpose IS 'email_verification or password_reset';