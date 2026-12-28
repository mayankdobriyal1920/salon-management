const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateCreateOrder,
  validateUpdateOrder,
  validateReceive,
  validateStockIn,
} = require('../utils/purchaseOrdersValidation');

// Multi-item purchase orders. Totals are computed server-side from the live
// product catalog + 18% GST; receiving an order atomically updates stock and
// writes an inventory movement for each received line.

const GST_RATE = 0.18;
const STATUS_LABEL = {
  draft: 'Draft',
  pending: 'Pending',
  partially_received: 'Partially Received',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);

const ORDER_COLUMNS = `
  o.id, o.po_number, to_char(o.po_date, 'YYYY-MM-DD') AS po_date,
  to_char(o.expected_date, 'YYYY-MM-DD') AS expected_date,
  o.supplier, o.billing_location, o.status, o.payment_terms,
  o.delivery_method, o.notes, o.sub_total, o.tax_amount, o.total_amount,
  o.created_at, o.updated_at`;

const ITEM_COLUMNS = `
  i.id, i.purchase_order_id, i.product_id, i.product_name, i.sku, i.barcode,
  i.unit, i.quantity, i.received_quantity, i.unit_price, i.total_price`;

function serializeItem(row) {
  return {
    id: String(row.id),
    purchaseOrderId: String(row.purchase_order_id),
    productId: String(row.product_id),
    productName: row.product_name,
    sku: row.sku,
    barcode: row.barcode,
    unit: row.unit,
    quantity: row.quantity,
    receivedQuantity: row.received_quantity,
    unitPrice: num(row.unit_price),
    totalPrice: num(row.total_price),
  };
}

function serializeOrder(row, itemRows = [], paidTotal = 0) {
  const items = itemRows.map(serializeItem);
  const amount = num(row.total_amount);
  return {
    id: String(row.id),
    poNumber: row.po_number,
    poDate: row.po_date,
    expectedDate: row.expected_date,
    supplier: row.supplier,
    billingLocation: row.billing_location,
    status: STATUS_LABEL[row.status] || row.status,
    storedStatus: row.status,
    paymentTerms: row.payment_terms,
    deliveryMethod: row.delivery_method,
    notes: row.notes ?? '',
    subTotal: num(row.sub_total),
    taxAmount: num(row.tax_amount),
    amount,
    quantity: items.reduce((sum, item) => sum + item.quantity, 0),
    received: items.reduce((sum, item) => sum + item.receivedQuantity, 0),
    itemCount: items.length,
    // T26: delivery status (above) and payment status stay separate.
    paidTotal,
    outstanding: Math.max(0, Math.round((amount - paidTotal) * 100) / 100),
    paymentStatus: paidTotal <= 0 ? 'unpaid' : paidTotal >= amount ? 'paid' : 'partial',
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ''),
    items,
  };
}

function parseOrderId(raw) {
  const orderId = Number(raw);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new ApiError(400, 'Invalid purchase order id.', { code: 'INVALID_ORDER_ID' });
  }
  return orderId;
}

/** Look up all products, snapshot their details and derive order totals. */
async function resolveItems(salon, inputItems) {
  const ids = inputItems.map((item) => item.productId);
  const { rows } = await query(
    `SELECT id, name, sku, barcode, unit, unit_cost
       FROM inventory_products
      WHERE salon_id = $1 AND id = ANY($2::bigint[])`,
    [salon, ids],
  );
  const byId = new Map(rows.map((row) => [String(row.id), row]));
  if (byId.size !== ids.length) {
    throw new ApiError(400, 'Some selected products are no longer available.', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { items: 'Some selected products are no longer available.' },
    });
  }

  const resolved = inputItems.map((item) => {
    const product = byId.get(String(item.productId));
    const unitPrice = item.unitPrice === null ? num(product.unit_cost) : item.unitPrice;
    return {
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      barcode: product.barcode,
      unit: product.unit,
      quantity: item.quantity,
      unitPrice,
      totalPrice: Number((item.quantity * unitPrice).toFixed(2)),
    };
  });
  const subTotal = Number(resolved.reduce((sum, item) => sum + item.totalPrice, 0).toFixed(2));
  const taxAmount = Number((subTotal * GST_RATE).toFixed(2));
  return { resolved, subTotal, taxAmount, totalAmount: Number((subTotal + taxAmount).toFixed(2)) };
}

async function insertItems(client, orderId, resolved) {
  for (const item of resolved) {
    await client.query(
      `INSERT INTO purchase_order_items
         (purchase_order_id, product_id, product_name, sku, barcode, unit,
          quantity, unit_price, total_price)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [orderId, item.productId, item.productName, item.sku, item.barcode,
        item.unit, item.quantity, item.unitPrice, item.totalPrice],
    );
  }
}

/** Fetch one order with its line items after a write. */
async function fetchOrder(salon, orderId) {
  const [orderResult, itemResult, paidResult] = await Promise.all([
    query(`SELECT ${ORDER_COLUMNS} FROM purchase_orders o WHERE o.salon_id = $1 AND o.id = $2`, [salon, orderId]),
    query(
      `SELECT ${ITEM_COLUMNS}
         FROM purchase_order_items i
         JOIN purchase_orders o ON o.id = i.purchase_order_id
        WHERE o.salon_id = $1 AND o.id = $2
        ORDER BY i.id`,
      [salon, orderId],
    ),
    paidTotals(salon, [orderId]),
  ]);
  return orderResult.rows[0]
    ? serializeOrder(orderResult.rows[0], itemResult.rows, paidResult.get(String(orderId)) ?? 0)
    : null;
}

/** T26: delivery is separate from payment. Supplier payments are T22
 *  expenses linked by purchase_order_id (entry_type 'supplier_payment');
 *  receiving stock never marks an order paid. */
async function paidTotals(salon, orderIds) {
  const map = new Map();
  if (!orderIds.length) return map;
  const { rows } = await query(
    `SELECT purchase_order_id, COALESCE(SUM(amount), 0) AS paid
       FROM expenses
      WHERE salon_id = $1 AND entry_type = 'supplier_payment'
        AND status <> 'cancelled' AND purchase_order_id = ANY($2::bigint[])
      GROUP BY purchase_order_id`,
    [salon, orderIds],
  );
  for (const row of rows) map.set(String(row.purchase_order_id), num(row.paid));
  return map;
}

/** Fetch one receipt (for replay responses). */
async function fetchReceipt(client, salon, receiptId) {
  const { rows } = await client.query(
    `SELECT r.id, r.receipt_ref, r.note, r.over_receipt, r.received_at,
            u.full_name AS received_by_name
       FROM purchase_receipts r
       LEFT JOIN users u ON u.id = r.received_by
      WHERE r.id = $1 AND r.salon_id = $2`,
    [receiptId, salon],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: String(row.id),
    receiptRef: row.receipt_ref ?? null,
    note: row.note ?? '',
    overReceipt: row.over_receipt,
    receivedBy: row.received_by_name ?? null,
    receivedAt: row.received_at instanceof Date ? row.received_at.toISOString() : String(row.received_at),
  };
}

/** GET /api/v1/inventory/purchase-orders */
async function list(req, res) {
  const salon = salonId(req);
  const [orderResult, itemResult] = await Promise.all([
    query(
      `SELECT ${ORDER_COLUMNS} FROM purchase_orders o
        WHERE o.salon_id = $1 ORDER BY o.created_at DESC, o.id DESC`,
      [salon],
    ),
    query(
      `SELECT ${ITEM_COLUMNS}
         FROM purchase_order_items i
         JOIN purchase_orders o ON o.id = i.purchase_order_id
        WHERE o.salon_id = $1
        ORDER BY i.id`,
      [salon],
    ),
  ]);
  const paid = await paidTotals(salon, orderResult.rows.map((row) => row.id));
  const byOrder = new Map();
  for (const item of itemResult.rows) {
    const key = String(item.purchase_order_id);
    if (!byOrder.has(key)) byOrder.set(key, []);
    byOrder.get(key).push(item);
  }
  res.json({
    orders: orderResult.rows.map((row) =>
      serializeOrder(row, byOrder.get(String(row.id)) ?? [], paid.get(String(row.id)) ?? 0),
    ),
  });
}

function poConflict(err) {
  if (err.code !== '23505') return false;
  const message = 'A purchase order with this number already exists.';
  throw new ApiError(409, message, {
    code: 'PO_NUMBER_IN_USE',
    fieldErrors: { poNumber: message },
  });
}

// POST /api/v1/inventory/purchase-orders — multipart: poNumber, poDate,
// expectedDate, supplier, billingLocation, status, paymentTerms,
// deliveryMethod, notes, items (JSON array).
async function create(req, res) {
  const input = validateCreateOrder(req.body);
  const salon = salonId(req);
  const totals = await resolveItems(salon, input.items);

  const client = await pool.connect();
  let orderId;
  try {
    await client.query('BEGIN');
    const inserted = await client.query(
      `INSERT INTO purchase_orders
         (salon_id, po_number, po_date, expected_date, supplier, billing_location,
          status, payment_terms, delivery_method, notes,
          sub_total, tax_amount, total_amount)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING id`,
      [salon, input.poNumber, input.poDate, input.expectedDate, input.supplier,
        input.billingLocation, input.status, input.paymentTerms,
        input.deliveryMethod, input.notes, totals.subTotal,
        totals.taxAmount, totals.totalAmount],
    );
    orderId = inserted.rows[0].id;
    await insertItems(client, orderId, totals.resolved);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') poConflict(err);
    throw err;
  } finally {
    client.release();
  }

  res.status(201).json({ order: await fetchOrder(salon, orderId) });
}

// PATCH /api/v1/inventory/purchase-orders/:id — partial edit; sending `items`
// replaces the line list and re-derives totals.
async function update(req, res) {
  const orderId = parseOrderId(req.params.id);
  const salon = salonId(req);
  const patch = validateUpdateOrder(req.body);

  const { rows: existingRows } = await query(
    `SELECT id, status FROM purchase_orders WHERE id = $1 AND salon_id = $2`,
    [orderId, salon],
  );
  const existing = existingRows[0];
  if (!existing) {
    throw new ApiError(404, 'Purchase order not found.', { code: 'ORDER_NOT_FOUND' });
  }
  if (existing.status === 'completed' || existing.status === 'partially_received') {
    throw new ApiError(400, 'A received purchase order cannot be edited.', {
      code: 'ORDER_ALREADY_RECEIVED',
    });
  }

  const totals = patch.items ? await resolveItems(salon, patch.items) : null;
  const COLUMN_BY_FIELD = {
    poNumber: 'po_number',
    poDate: 'po_date',
    expectedDate: 'expected_date',
    supplier: 'supplier',
    billingLocation: 'billing_location',
    status: 'status',
    paymentTerms: 'payment_terms',
    deliveryMethod: 'delivery_method',
    notes: 'notes',
  };
  const sets = [];
  const values = [];
  for (const [field, column] of Object.entries(COLUMN_BY_FIELD)) {
    if (patch[field] !== undefined) {
      values.push(patch[field]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (totals) {
    values.push(totals.subTotal);
    sets.push(`sub_total = $${values.length}`);
    values.push(totals.taxAmount);
    sets.push(`tax_amount = $${values.length}`);
    values.push(totals.totalAmount);
    sets.push(`total_amount = $${values.length}`);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (sets.length) {
      values.push(orderId, salon);
      await client.query(
        `UPDATE purchase_orders SET ${sets.join(', ')}, updated_at = now()
          WHERE id = $${values.length - 1} AND salon_id = $${values.length}`,
        values,
      );
    }
    if (totals) {
      await client.query('DELETE FROM purchase_order_items WHERE purchase_order_id = $1', [orderId]);
      await insertItems(client, orderId, totals.resolved);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') poConflict(err);
    throw err;
  } finally {
    client.release();
  }

  res.json({ order: await fetchOrder(salon, orderId) });
}

// POST /api/v1/inventory/purchase-orders/:id/receive
// Body {} receives all remaining quantities; { items: [{ productId, quantity }] }
// receives specific amounts. Atomically increments product stock + logs movements.
/** POST /api/v1/inventory/purchase-orders/:id/receive — T26.
 *
 *  Records a DELIVERY event (purchase_receipts + per-line Stock In
 *  movements). Deliveries never touch payment: supplier payments are T22
 *  expenses linked by purchase_order_id.
 *
 *  Replay safety: a client-supplied `receiptRef` is unique per salon —
 *  replaying a receipt returns the existing one and changes no stock (the
 *  A04 double-receipt defect class). Over-receipt is explicit: rejected
 *  with OVER_RECEIPT unless `allowOverReceipt: true`, which records the
 *  excess and flags the receipt.
 */
async function receive(req, res) {
  const orderId = parseOrderId(req.params.id);
  const salon = salonId(req);
  const { items: requested, receiptRef, allowOverReceipt, note } = validateReceive(req.body);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Replay guard: an existing receipt with this reference is returned
    // as-is — stock is never touched twice.
    if (receiptRef) {
      const { rows: existing } = await client.query(
        `SELECT id FROM purchase_receipts
          WHERE salon_id = $1 AND receipt_ref = $2`,
        [salon, receiptRef],
      );
      if (existing[0]) {
        await client.query('COMMIT');
        const order = await fetchOrder(salon, orderId);
        const receipt = await fetchReceipt(client, salon, existing[0].id);
        return res.json({ order, receipt, replay: true });
      }
    }

    const { rows: orderRows } = await client.query(
      `SELECT id, po_number, status FROM purchase_orders
        WHERE id = $1 AND salon_id = $2 FOR UPDATE`,
      [orderId, salon],
    );
    const order = orderRows[0];
    if (!order) {
      throw new ApiError(404, 'Purchase order not found.', { code: 'ORDER_NOT_FOUND' });
    }
    if (['cancelled', 'completed', 'draft'].includes(order.status)) {
      throw new ApiError(400, 'This purchase order cannot be received.', {
        code: 'ORDER_NOT_RECEIVABLE',
      });
    }

    const { rows: itemRows } = await client.query(
      `SELECT ${ITEM_COLUMNS}
         FROM purchase_order_items i WHERE i.purchase_order_id = $1
        ORDER BY i.id FOR UPDATE`,
      [orderId],
    );

    // Explicit over-receipt check before anything is written.
    if (requested && !allowOverReceipt) {
      for (const entry of requested) {
        const item = itemRows.find((row) => String(row.product_id) === String(entry.productId));
        if (!item) continue;
        const remaining = item.quantity - item.received_quantity;
        if (entry.quantity > remaining) {
          throw new ApiError(409, `Over-receipt: only ${remaining} more expected on that line. Receive the excess explicitly.`, {
            code: 'OVER_RECEIPT',
            fieldErrors: { quantity: `Only ${remaining} more expected.` },
          });
        }
      }
    }

    const receiptInsert = await client.query(
      `INSERT INTO purchase_receipts (salon_id, purchase_order_id, receipt_ref, note, received_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [salon, orderId, receiptRef, note, req.user.id],
    );
    const receiptId = receiptInsert.rows[0].id;
    let overReceipt = false;
    const receivedLines = [];

    for (const item of itemRows) {
      const remaining = item.quantity - item.received_quantity;
      const asked = requested
        ? (requested.find((entry) => String(entry.productId) === String(item.product_id))?.quantity ?? 0)
        : Math.max(remaining, 0);
      if (asked <= 0) continue;

      const receiveQty = allowOverReceipt ? asked : Math.min(remaining, asked);
      if (receiveQty <= 0) continue;
      if (allowOverReceipt && asked > remaining) overReceipt = true;

      await client.query(
        'UPDATE purchase_order_items SET received_quantity = received_quantity + $1 WHERE id = $2',
        [receiveQty, item.id],
      );
      await client.query(
        'UPDATE inventory_products SET quantity = quantity + $1, updated_at = now() WHERE id = $2 AND salon_id = $3',
        [receiveQty, item.product_id, salon],
      );
      await client.query(
        `INSERT INTO inventory_movements
           (salon_id, product_id, change_amount, stock_before, stock_after, reason, type, reference_no, created_by)
         VALUES ($1, $2, $3,
                 (SELECT quantity FROM inventory_products WHERE id = $2 AND salon_id = $1) - $3,
                 (SELECT quantity FROM inventory_products WHERE id = $2 AND salon_id = $1),
                 $4, 'Stock In', $5, $6)`,
        [salon, item.product_id, receiveQty, `Purchase receipt ${order.po_number}`,
          `PO_RCPT:${receiptId}:${item.id}`, req.user.id],
      );
      receivedLines.push({
        poItemId: String(item.id),
        productId: String(item.product_id),
        productName: item.product_name,
        quantity: receiveQty,
        overBy: allowOverReceipt ? Math.max(0, asked - remaining) : 0,
      });
    }

    if (overReceipt) {
      await client.query(
        'UPDATE purchase_receipts SET over_receipt = true WHERE id = $1',
        [receiptId],
      );
    }

    const { rows: updatedItems } = await client.query(
      'SELECT quantity, received_quantity FROM purchase_order_items WHERE purchase_order_id = $1',
      [orderId],
    );
    const allReceived = updatedItems.every((item) => item.received_quantity >= item.quantity);
    const anyReceived = updatedItems.some((item) => item.received_quantity > 0);
    const nextStatus = allReceived ? 'completed' : anyReceived ? 'partially_received' : order.status;
    if (nextStatus !== order.status) {
      await client.query(
        'UPDATE purchase_orders SET status = $1, updated_at = now() WHERE id = $2 AND salon_id = $3',
        [nextStatus, orderId, salon],
      );
    }
    await client.query('COMMIT');

    const receipt = await fetchReceipt(client, salon, receiptId);
    res.json({
      order: await fetchOrder(salon, orderId),
      receipt: { ...receipt, lines: receivedLines },
      replay: false,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** Receipt history for one order — delivery audit trail (T26). */
async function receipts(req, res) {
  const orderId = parseOrderId(req.params.id);
  const salon = salonId(req);

  const { rows: orderRows } = await query(
    'SELECT id FROM purchase_orders WHERE id = $1 AND salon_id = $2',
    [orderId, salon],
  );
  if (!orderRows[0]) {
    throw new ApiError(404, 'Purchase order not found.', { code: 'ORDER_NOT_FOUND' });
  }

  const { rows } = await query(
    `SELECT r.id, r.receipt_ref, r.note, r.over_receipt, r.received_at,
            u.full_name AS received_by_name
       FROM purchase_receipts r
       LEFT JOIN users u ON u.id = r.received_by
      WHERE r.salon_id = $1 AND r.purchase_order_id = $2
      ORDER BY r.received_at DESC, r.id DESC`,
    [salon, orderId],
  );

  // Line detail straight from the movement trail.
  const { rows: movementRows } = await query(
    `SELECT m.reference_no, p.name AS product_name, m.change_amount, m.stock_after
       FROM inventory_movements m
       JOIN inventory_products p ON p.id = m.product_id
      WHERE m.salon_id = $1 AND m.reference_no LIKE $2
      ORDER BY m.id`,
    [salon, 'PO_RCPT:%'],
  );
  const byReceipt = new Map();
  for (const row of movementRows) {
    const parts = String(row.reference_no).split(':');
    const receiptId = parts[1];
    if (!byReceipt.has(receiptId)) byReceipt.set(receiptId, []);
    byReceipt.get(receiptId).push({
      productName: row.product_name,
      quantity: Number(row.change_amount),
      stockAfter: Number(row.stock_after),
    });
  }

  res.json({
    receipts: rows.map((row) => ({
      id: String(row.id),
      receiptRef: row.receipt_ref ?? null,
      note: row.note ?? '',
      overReceipt: row.over_receipt,
      receivedBy: row.received_by_name ?? null,
      receivedAt: row.received_at instanceof Date ? row.received_at.toISOString() : String(row.received_at),
      lines: byReceipt.get(String(row.id)) ?? [],
    })),
  });
}

/** POST /api/v1/inventory/products/:id/stock-in — T26 simple shortcut.
 *  Body: { quantity: integer ≥ 1, reason?: string (default 'Stock In') }.
 *  No purchase order required; writes a Stock In movement. */
async function stockIn(req, res) {
  const productId = Number(req.params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    throw new ApiError(400, 'Invalid product id.', { code: 'INVALID_PRODUCT_ID' });
  }
  const input = validateStockIn(req.body);
  const salon = salonId(req);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT id, name, sku, quantity FROM inventory_products WHERE id = $1 AND salon_id = $2 FOR UPDATE',
      [productId, salon],
    );
    const product = rows[0];
    if (!product) {
      throw new ApiError(404, 'Product not found.', { code: 'PRODUCT_NOT_FOUND' });
    }
    await client.query(
      'UPDATE inventory_products SET quantity = quantity + $1, is_draft = false, updated_at = now() WHERE id = $2',
      [input.quantity, productId],
    );
    await client.query(
      `INSERT INTO inventory_movements
         (salon_id, product_id, change_amount, stock_before, stock_after, reason, type, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, 'Stock In', $7)`,
      [salon, productId, input.quantity, product.quantity,
        product.quantity + input.quantity, input.reason, req.user.id],
    );
    await client.query('COMMIT');
    res.json({
      product: { id: String(product.id), quantity: product.quantity + input.quantity },
      received: input.quantity,
      reason: input.reason,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** DELETE /api/v1/inventory/purchase-orders/:id */
async function remove(req, res) {
  const orderId = parseOrderId(req.params.id);
  const salon = salonId(req);
  const { rowCount } = await query(
    'DELETE FROM purchase_orders WHERE id = $1 AND salon_id = $2',
    [orderId, salon],
  );
  if (!rowCount) {
    throw new ApiError(404, 'Purchase order not found.', { code: 'ORDER_NOT_FOUND' });
  }
  res.json({ message: 'Purchase order deleted.' });
}

module.exports = { list, create, update, receive, receipts, stockIn, remove };