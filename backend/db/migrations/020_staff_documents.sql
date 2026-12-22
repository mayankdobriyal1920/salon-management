-- 020_staff_documents.sql — staff & business documents stored in Cloudflare R2.

CREATE TABLE IF NOT EXISTS document_folders (
  id          BIGSERIAL PRIMARY KEY,
  salon_id    BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name        TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS document_folders_salon_idx ON document_folders (salon_id);
CREATE UNIQUE INDEX IF NOT EXISTS document_folders_salon_name_key
  ON document_folders (salon_id, lower(name));

CREATE TABLE IF NOT EXISTS staff_documents (
  id          BIGSERIAL PRIMARY KEY,
  salon_id    BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  folder_id   BIGINT REFERENCES document_folders(id) ON DELETE SET NULL,
  staff_id    BIGINT REFERENCES staff(id) ON DELETE SET NULL,
  name        TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 200),
  category    TEXT NOT NULL DEFAULT 'Contracts' CHECK (char_length(btrim(category)) BETWEEN 1 AND 60),
  person      TEXT NOT NULL DEFAULT 'Business' CHECK (char_length(btrim(person)) BETWEEN 1 AND 120),
  file_type   TEXT NOT NULL DEFAULT 'pdf' CHECK (file_type IN ('pdf', 'doc', 'xls', 'txt', 'img')),
  file_url    TEXT NOT NULL,
  file_key    TEXT NOT NULL,
  mime_type   TEXT NOT NULL,
  size_bytes  INTEGER NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
  expiry_date DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS staff_documents_salon_idx ON staff_documents (salon_id, created_at DESC);

DROP TRIGGER IF EXISTS staff_documents_set_updated_at ON staff_documents;
CREATE TRIGGER staff_documents_set_updated_at
  BEFORE UPDATE ON staff_documents
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();