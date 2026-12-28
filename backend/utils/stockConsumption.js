// T25 — stock consumption with exactly-once guards and a visible shortage
// policy. Used by two channels that must never consume the same item twice:
//
//   • retail lines on bills — deducted when the bill becomes FINAL
//     (reference SALE:{billId}); holds never deduct
//   • service recipes — consumed when an appointment is COMPLETED
//     (reference APPT:{appointmentId}:{productId}); cancelled/no-show
//     appointments consume zero
//
// EXACTLY-ONCE: every consumption attempt carries a stable reference. The
// pre-check inside the caller's transaction skips movements that already
// exist, so retries, re-finalize and re-completion cannot double-deduct.
//
// SHORTAGE POLICY (visible, never blocking): billing and service completion
// are NOT blocked by missing stock. Consumption deducts what is available
// (clamped), records the actual movement — including a zero-change row when
// nothing was available, so the trail shows the attempt — and reports the
// shortage for the UI. The safe correction path afterwards is the T24 stock
// count / adjustment (both reason-recorded).
//
// PARTIAL CONTENT: products with a content size (e.g. 500 ml bottles) track
// sub-unit usage (20 ml used by a service) via `content_change`; remaining
// content is derived (quantity × content − partial consumption), never
// stored, so it cannot drift.
const ApiError = require('./ApiError');

/** Exactly-once guard: has this reference already produced a movement? */
async function alreadyConsumed(client, productId, reference) {
  const { rows } = await client.query(
    'SELECT 1 FROM inventory_movements WHERE product_id = $1 AND reference_no = $2 LIMIT 1',
    [productId, reference],
  );
  return Boolean(rows[0]);
}

/** Deduct whole units (bill product lines, unit-based recipes, returns).
 *  Caller must hold a transaction. Returns a shortage record. */
async function deductUnits(client, { salon, productId, quantity, reference, reason, userId, type = 'Stock Out' }) {
  if (await alreadyConsumed(client, productId, reference)) {
    return { productId: String(productId), requested: quantity, deducted: 0, missing: 0, replay: true };
  }

  const { rows } = await client.query(
    'SELECT id, quantity FROM inventory_products WHERE id = $1 AND salon_id = $2 FOR UPDATE',
    [productId, salon],
  );
  if (!rows[0]) {
    throw new ApiError(404, 'Product not found.', { code: 'PRODUCT_NOT_FOUND' });
  }

  const available = Number(rows[0].quantity);
  const deducted = Math.max(0, Math.min(quantity, available));
  const missing = quantity - deducted;
  const movementReason = missing > 0 ? `${reason} (short by ${missing})` : reason;

  await client.query(
    'UPDATE inventory_products SET quantity = $3, updated_at = now() WHERE id = $1 AND salon_id = $2',
    [productId, salon, available - deducted],
  );
  await client.query(
    `INSERT INTO inventory_movements
       (salon_id, product_id, change_amount, stock_before, stock_after, reason, type, reference_no, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [salon, productId, -deducted, available, available - deducted, movementReason, type, reference, userId],
  );

  return { productId: String(productId), requested: quantity, deducted, missing };
}

/** Consume PARTIAL content from a content-sized product (service recipes).
 *  Caller must hold a transaction. Returns a shortage record. */
async function consumeContent(client, { salon, productId, amount, reference, reason, userId }) {
  if (await alreadyConsumed(client, productId, reference)) {
    return { productId: String(productId), requested: amount, deducted: 0, missing: 0, replay: true };
  }

  const { rows } = await client.query(
    `SELECT p.id, p.quantity, p.content_quantity,
            COALESCE((SELECT SUM(-m.content_change) FROM inventory_movements m
                       WHERE m.product_id = p.id AND m.content_change < 0), 0) AS consumed
       FROM inventory_products p
      WHERE p.id = $1 AND p.salon_id = $2
      FOR UPDATE OF p`,
    [productId, salon],
  );
  if (!rows[0]) {
    throw new ApiError(404, 'Product not found.', { code: 'PRODUCT_NOT_FOUND' });
  }

  const content = rows[0].content_quantity == null ? null : Number(rows[0].content_quantity);
  if (content == null) {
    // Not a content-sized product — fall back to whole-unit deduction.
    return deductUnits(client, {
      salon, productId, quantity: Math.max(1, Math.round(amount)),
      reference, reason, userId,
    });
  }

  const quantity = Number(rows[0].quantity);
  const consumed = Number(rows[0].consumed);
  const remaining = Math.max(0, quantity * content - consumed);
  const deducted = Math.min(amount, remaining);
  const missing = Math.max(0, amount - deducted);
  const movementReason = missing > 0 ? `${reason} (short by ${missing})` : reason;

  await client.query(
    `INSERT INTO inventory_movements
       (salon_id, product_id, change_amount, content_change, stock_before, stock_after,
        reason, type, reference_no, created_by)
     VALUES ($1, $2, 0, $3, $4, $4, $5, 'Stock Out', $6, $7)`,
    [salon, productId, -deducted, quantity, movementReason, reference, userId],
  );

  return { productId: String(productId), requested: amount, deducted, missing };
}

/** Consume one recipe line: content-sized products use partial content,
 *  everything else whole units. */
async function consumeRecipe(client, opts) {
  const { rows } = await client.query(
    'SELECT content_quantity FROM inventory_products WHERE id = $1 AND salon_id = $2',
    [opts.productId, opts.salon],
  );
  const hasContent = rows[0] && rows[0].content_quantity != null;
  return hasContent ? consumeContent(client, opts) : deductUnits(client, { ...opts, type: opts.type || 'Stock Out' });
}

module.exports = { deductUnits, consumeContent, consumeRecipe };