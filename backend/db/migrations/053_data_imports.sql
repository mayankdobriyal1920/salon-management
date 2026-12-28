-- 053_data_imports.sql — T31: data import/export job tracking.
--
-- Tracks CSV import/export jobs for audit and replay safety.
-- Import jobs are idempotent: re-importing the same file does not create
-- duplicate records because upserts are keyed on natural keys
-- (phone for customers, SKU for services/inventory).
--
-- import_data stores the parsed and validated rows from a preview step,
-- so the confirm step can apply them without re-parsing the file.

CREATE TABLE IF NOT EXISTS data_imports (
  id               BIGSERIAL PRIMARY KEY,
  salon_id         BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  type             TEXT NOT NULL CHECK (type IN ('services', 'customers', 'inventory')),
  status           TEXT NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'completed', 'failed')),
  row_count        INTEGER NOT NULL DEFAULT 0 CHECK (row_count >= 0),
  success_count    INTEGER NOT NULL DEFAULT 0 CHECK (success_count >= 0),
  error_count      INTEGER NOT NULL DEFAULT 0 CHECK (error_count >= 0),
  error_summary    TEXT, -- JSON array of error messages, truncated if long
  import_data      JSONB NOT NULL DEFAULT '[]'::jsonb, -- parsed/validated rows from preview
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at     TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS data_imports_salon_idx ON data_imports (salon_id);
CREATE INDEX IF NOT EXISTS data_imports_type_idx ON data_imports (type, status);

DROP TRIGGER IF EXISTS data_imports_set_updated_at ON data_imports;
CREATE TRIGGER data_imports_set_updated_at
  BEFORE UPDATE ON data_imports
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();