-- 046_purchase_receipts.sql — T26: replay-safe purchase receipts.
--
-- A receipt is a delivery event: who received what, when, against which
-- purchase order. Deliveries stay separate from payments (supplier payments
-- are T22 expenses linked by purchase_order_id — receiving never pays).
--
-- `receipt_ref` is an optional client-supplied idempotency reference:
-- replaying a receipt (network retry, double-tap) returns the existing
-- receipt and touches no stock — the A04 "same order received twice"
-- defect class is impossible. Line-level stock movements carry the
-- reference PO_RCPT:{receiptId}:{itemId} so every line is auditable.

CREATE TABLE IF NOT EXISTS purchase_receipts (
  id                BIGSERIAL PRIMARY KEY,
  salon_id          BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  purchase_order_id BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  receipt_ref       TEXT CHECK (receipt_ref IS NULL
                       OR char_length(btrim(receipt_ref)) BETWEEN 1 AND 60),
  note              TEXT CHECK (note IS NULL OR char_length(btrim(note)) <= 300),
  over_receipt      BOOLEAN NOT NULL DEFAULT false,
  received_by       BIGINT REFERENCES users(id) ON DELETE SET NULL,
  received_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One receipt per client reference per salon (the replay guard).
CREATE UNIQUE INDEX IF NOT EXISTS purchase_receipts_salon_ref_key
  ON purchase_receipts (salon_id, receipt_ref) WHERE receipt_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS purchase_receipts_order_idx
  ON purchase_receipts (purchase_order_id, received_at DESC);