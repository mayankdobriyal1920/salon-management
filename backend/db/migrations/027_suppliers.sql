-- 027_suppliers.sql — salon supplier profiles.
--
-- Suppliers hold contact/address/business terms used by purchase orders and
-- product records. Names, codes and (when present) GSTINs are unique per
-- salon, case-insensitively. Optional attachments live in R2.

CREATE TABLE IF NOT EXISTS suppliers (
  id                BIGSERIAL PRIMARY KEY,
  salon_id          BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  supplier_code     TEXT NOT NULL CHECK (char_length(btrim(supplier_code)) BETWEEN 1 AND 24),
  name              TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 90),
  type              TEXT NOT NULL DEFAULT 'Product Supplier'
                      CHECK (type IN ('Product Supplier', 'Brand Distributor', 'Distributor', 'General Supplier')),
  status            TEXT NOT NULL DEFAULT 'active'
                      CHECK (status IN ('active', 'on_hold', 'inactive', 'draft')),
  category          TEXT
                      CHECK (category IS NULL OR category IN ('Hair Care', 'Skin Care', 'Salon Essentials', 'Waxing', 'Other')),
  contact           TEXT NOT NULL CHECK (char_length(btrim(contact)) BETWEEN 1 AND 70),
  phone             TEXT NOT NULL CHECK (char_length(btrim(phone)) BETWEEN 1 AND 30),
  email             TEXT NOT NULL CHECK (char_length(btrim(email)) BETWEEN 1 AND 110),
  billing_address   TEXT NOT NULL CHECK (char_length(btrim(billing_address)) BETWEEN 1 AND 500),
  same_as_billing   BOOLEAN NOT NULL DEFAULT true,
  shipping_address  TEXT CHECK (shipping_address IS NULL OR char_length(shipping_address) <= 500),
  gstin             TEXT CHECK (gstin IS NULL OR char_length(gstin) <= 20),
  pan               TEXT CHECK (pan IS NULL OR char_length(pan) <= 12),
  payment_terms     TEXT NOT NULL DEFAULT 'Net 30 Days',
  credit_limit      NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
  delivery_lead_days INTEGER NOT NULL DEFAULT 0 CHECK (delivery_lead_days BETWEEN 0 AND 999),
  currency          TEXT NOT NULL DEFAULT 'INR (₹)',
  notes             TEXT CHECK (notes IS NULL OR char_length(notes) <= 300),
  attachment_url    TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS suppliers_salon_code_key
  ON suppliers (salon_id, lower(supplier_code));
CREATE UNIQUE INDEX IF NOT EXISTS suppliers_salon_name_key
  ON suppliers (salon_id, lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS suppliers_salon_gstin_key
  ON suppliers (salon_id, lower(gstin))
  WHERE gstin IS NOT NULL AND btrim(gstin) <> '';
CREATE INDEX IF NOT EXISTS suppliers_salon_idx ON suppliers (salon_id);

DROP TRIGGER IF EXISTS suppliers_set_updated_at ON suppliers;
CREATE TRIGGER suppliers_set_updated_at
  BEFORE UPDATE ON suppliers
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();