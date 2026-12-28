-- 047_over_receipt_cap.sql — T26: allow explicit over-receipts.
--
-- Migration 025-era constraint capped received_quantity at the ordered
-- quantity. T26 handles over-receipt EXPLICITLY (rejected by default;
-- recorded with a receipt flag when `allowOverReceipt: true`), so the cap
-- is relaxed to keep received_quantity non-negative only. The over-receipt
-- itself stays visible: receipt.over_receipt + the movement trail.

ALTER TABLE purchase_order_items DROP CONSTRAINT IF EXISTS purchase_order_items_check;
ALTER TABLE purchase_order_items ADD CONSTRAINT purchase_order_items_check
  CHECK (received_quantity >= 0);