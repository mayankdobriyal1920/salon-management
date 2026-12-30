-- 001_init.sql — SalonStudio backend baseline schema.
--
-- Add future changes as new files named NNN_description.sql (e.g. 002_users.sql)
-- and run `npm run migrate`. Each file is applied exactly once, inside a transaction.

CREATE TABLE IF NOT EXISTS app_meta (
  key        TEXT PRIMARY KEY,
  value      JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);