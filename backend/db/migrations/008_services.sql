-- 008_services.sql — pricing, duration, description and photo for services.
--
-- Services start as name-only rows created during onboarding; the Add
-- Service form fills in the rest. Services are always available for online
-- booking (no per-service booking flag) and have no staff assignment.
-- Photos live in Cloudflare R2; only the public URL is stored here.

ALTER TABLE services
  ADD COLUMN IF NOT EXISTS price NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  ADD COLUMN IF NOT EXISTS duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK (duration_minutes BETWEEN 1 AND 1440),
  ADD COLUMN IF NOT EXISTS description TEXT CHECK (description IS NULL OR char_length(description) <= 250),
  ADD COLUMN IF NOT EXISTS image_url TEXT;