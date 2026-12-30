const { pool, query } = require('../db/pool');
const { deductUnits } = require('../utils/stockConsumption');
const ApiError = require('../utils/ApiError');
const { validateBill } = require('../utils/billValidation');

// Bills are record-only: no payment is processed on the platform. The
// payment method is stored purely as a record of how the customer paid.
//
// Bills have two statuses (see migration 030_bill_holds):
//   draft — a held bill; every field is persisted server-side so a refresh
//           or another device restores the exact same state (T02).
//   final — a completed sale record. Finalizing a draft flips the same row
//           atomically, so a double resume can never create two sales.

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);

const isoDay = (value) => (value instanceof Date
  ? value.toISOString().slice(0, 10)
  : String(value ?? '').slice(0, 10));

const BILL_SELECT = `
  SELECT b.id, b.customer_name, b.customer_phone, b.bill_date, b.customer_type,
         b.payment_method, b.subtotal, b.discount, b.total, b.notes,
         b.queue_number, b.status, b.created_at,
         b.payment_status, b.change_due, b.customer_id, b.receipt_number
    FROM bills b`;

/** T20 — assign the next per-salon receipt number inside the caller's
 *  transaction. Atomic via a single counter UPDATE; formatted with the
 *  salon's invoice_prefix (default SD), zero-padded to 6 digits.
 *  Returns the number, or null when no counter row exists (defensive). */
async function assignReceiptNumber(executor, salon) {
  const { rows: prefixRows } = await executor.query(
    'SELECT invoice_prefix FROM salon_settings WHERE salon_id = $1',
    [salon],
  );
  const prefix = (prefixRows[0]?.invoice_prefix || 'SD').trim().toUpperCase() || 'SD';
  const { rows } = await executor.query(
    `UPDATE salons SET receipt_counter = receipt_counter + 1
      WHERE id = $1
      RETURNING receipt_counter`,
    [salon],
  );
  if (!rows[0]) return null;
  return `${prefix}-${String(rows[0].receipt_counter).padStart(6, '0')}`;
}

async function itemsFor(billId) {
  const { rows } = await query(
    `SELECT item_type, item_id, name, price, quantity, tax_amount
       FROM bill_items WHERE bill_id = $1 ORDER BY id`,
    [billId],
  );
  return rows.map((row) => ({
    type: row.item_type,
    itemId: row.item_id == null ? null : String(row.item_id),
    name: row.name,
    price: num(row.price),
    quantity: row.quantity,
    tax: num(row.tax_amount),
  }));
}

async function serializeBill(row) {
  return {
    id: String(row.id),
    customerId: row.customer_id == null ? null : String(row.customer_id),
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    date: isoDay(row.bill_date),
    customerType: row.customer_type,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    subtotal: num(row.subtotal),
    discount: num(row.discount),
    total: num(row.total),
    tax: num(row.tax_amount),
    changeDue: num(row.change_due),
    notes: row.notes,
    queueNumber: row.queue_number == null ? null : Number(row.queue_number),
    receiptNumber: row.receipt_number || null,
    status: row.status,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    items: await itemsFor(row.id),
  };
}

/** Price of one service for a customer type (category price, else base). */
async function servicePrice(salon, serviceId, customerType) {
  const { rows } = await query(
    'SELECT name, price, category_prices FROM services WHERE id = $1 AND salon_id = $2 AND is_active',
    [serviceId, salon],
  );
  if (!rows[0]) {
    throw new ApiError(400, 'Some selected services are no longer available.', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { services: 'Some selected services are no longer available.' },
    });
  }
  const categoryPrice = rows[0].category_prices?.[customerType];
  const unit = Number.isFinite(categoryPrice) && categoryPrice >= 0
    ? num(categoryPrice)
    : num(rows[0].price);
  return { name: rows[0].name, unit };
}

async function addonPrice(salon, addonId) {
  const { rows } = await query(
    'SELECT name, price FROM service_addons WHERE id = $1 AND salon_id = $2',
    [addonId, salon],
  );
  if (!rows[0]) {
    throw new ApiError(400, 'Some selected add-ons are no longer available.', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { addons: 'Some selected add-ons are no longer available.' },
    });
  }
  return { name: rows[0].name, unit: num(rows[0].price) };
}

/** Parse a tax rate string like '18% GST' into a numeric percentage. */
function parseTaxRate(value) {
  if (!value) return 0;
  const match = String(value).match(/(\d+(?:\.\d+)?)%/);
  return match ? Number(match[1]) : 0;
}

/** Determine tax mode from rate: 0% = disabled, anything else = inclusive (GST in India is inclusive). */
function taxModeFromRate(rate) {
  return rate > 0 ? 'inclusive' : 'disabled';
}

/** Calculate tax for a line item subtotal. */
function taxOnAmount(amount, rate, mode) {
  if (!rate || mode === 'disabled') return 0;
  if (mode === 'exclusive') return amount * rate / 100;
  // inclusive: price already includes tax, extract tax portion
  return amount * rate / (100 + rate);
}

/** Price every selected line against the live catalogue (server-side truth).
 *  Single calculation path used by create, hold, updateHold and finalize.
 */
async function priceLines(salon, input) {
  let subtotal = 0;
  let discountableSubtotal = 0;
  const lines = [];
  for (const entry of input.services) {
    const { name, unit } = await servicePrice(salon, entry.id, input.customerType);
    const lineSubtotal = unit * entry.quantity;
    subtotal += lineSubtotal;
    discountableSubtotal += lineSubtotal;
    lines.push({ type: 'service', id: entry.id, name, price: unit, quantity: entry.quantity, lineSubtotal });
  }
  for (const entry of input.addons) {
    const { name, unit } = await addonPrice(salon, entry.id);
    const lineSubtotal = unit * entry.quantity;
    subtotal += lineSubtotal;
    discountableSubtotal += lineSubtotal;
    lines.push({ type: 'addon', id: entry.id, name, price: unit, quantity: entry.quantity, lineSubtotal });
  }
  // T25: retail product lines priced at the catalogue selling price.
  // Products are not discountable (discounts apply to services/add-ons).
  for (const entry of input.products || []) {
    const { rows } = await query(
      `SELECT name, selling_price FROM inventory_products
        WHERE id = $1 AND salon_id = $2 AND is_draft = false`,
      [entry.id, salon],
    );
    if (!rows[0]) {
      throw new ApiError(400, 'Validation failed', {
        code: 'VALIDATION_ERROR',
        fieldErrors: { products: 'Some selected products are no longer available.' },
      });
    }
    const unit = num(rows[0].selling_price);
    const lineSubtotal = unit * entry.quantity;
    subtotal += lineSubtotal;
    lines.push({ type: 'product', id: entry.id, name: rows[0].name, price: unit, quantity: entry.quantity, lineSubtotal });
  }

  // Promotional offers (percentage / flat / combo / buy-get).
  // Flat/combo/buy-get are stored as line items. Percentage is applied below
  // against the eligible services subtotal.
  let pctDiscountTotal = 0;
  for (const entry of input.offers || []) {
    const { rows } = await query(
      `SELECT name, offer_code, benefit_type, benefit_value
         FROM offers WHERE id = $1 AND salon_id = $2 AND status = 'active'`,
      [entry.id, salon],
    );
    if (!rows[0]) {
      throw new ApiError(400, 'Validation failed', {
        code: 'VALIDATION_ERROR',
        fieldErrors: { offers: 'Some selected offers are no longer available.' },
      });
    }
    const offer = rows[0];
    const bv = num(offer.benefit_value);
    let unit = 0;
    if (offer.benefit_type === 'combo') {
      unit = bv;
    } else if (offer.benefit_type === 'flat' || offer.benefit_type === 'buy-get') {
      unit = -bv;
    }
    // percentage: computed below against eligible services subtotal.
    const lineSubtotal = unit * entry.quantity;
    subtotal += lineSubtotal;
    discountableSubtotal += lineSubtotal;
    lines.push({ type: 'offer', id: entry.id, name: `${offer.name} (${offer.offer_code})`, price: unit, quantity: entry.quantity, lineSubtotal, offerType: offer.benefit_type, benefitValue: bv });

    if (offer.benefit_type === 'percentage') {
      // Compute eligible services subtotal for this offer.
      let eligibleSubtotal = 0;
      for (const se of input.services || []) {
        const { rows: srows } = await query(
          'SELECT name, price, category_prices FROM services WHERE id = $1 AND salon_id = $2 AND is_active',
          [se.id, salon],
        );
        if (!srows[0]) continue;
        const cp = srows[0].category_prices || {};
        const catPrice = cp[input.customerType] || cp.default;
        const unitPrice = (catPrice !== undefined && !isNaN(Number(catPrice)))
          ? Number(catPrice) : num(srows[0].price);
        eligibleSubtotal += unitPrice * se.quantity;
      }
      pctDiscountTotal += Math.round(eligibleSubtotal * (bv / 100) * 100) / 100;
    }
  }

  // Apply percentage offer discount.
  if (pctDiscountTotal > 0) {
    subtotal -= pctDiscountTotal;
    discount += pctDiscountTotal;
    lines.push({ type: 'offer', id: 'pct-offer', name: 'Percentage offer discount', price: -pctDiscountTotal, quantity: 1, lineSubtotal: -pctDiscountTotal, offerType: 'percentage' });
  }

  // Service bundles / packages.
  for (const entry of input.packages || []) {
    const { rows } = await query(
      `SELECT name, package_code, price FROM packages WHERE id = $1 AND salon_id = $2 AND status = 'active'`,
      [entry.id, salon],
    );
    if (!rows[0]) {
      throw new ApiError(400, 'Validation failed', {
        code: 'VALIDATION_ERROR',
        fieldErrors: { packages: 'Some selected packages are no longer available.' },
      });
    }
    const pkg = rows[0];
    const unit = num(pkg.price);
    const lineSubtotal = unit * entry.quantity;
    subtotal += lineSubtotal;
    discountableSubtotal += lineSubtotal;
    lines.push({ type: 'package', id: entry.id, name: `${pkg.name} (${pkg.package_code})`, price: unit, quantity: entry.quantity, lineSubtotal });
  }
  // T16: an excessive discount is rejected, never silently clamped into a
  // 100%-off bill.
  if (input.discount > discountableSubtotal) {
    throw new ApiError(400, 'Validation failed', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { discount: 'Discount cannot be more than the bill amount.' },
    });
  }
  const discount = Math.min(input.discount, discountableSubtotal);
  const taxableBase = subtotal - discount;

  // Determine tax rate from salon preferences.
  const { rows } = await query(
    'SELECT default_tax_rate FROM salon_preferences WHERE salon_id = $1',
    [salon]
  );
  let taxRate = 0;
  let taxMode = 'disabled';
  if (rows[0] && rows[0].default_tax_rate) {
    taxRate = parseTaxRate(rows[0].default_tax_rate);
    taxMode = taxModeFromRate(taxRate);
  }

  let taxAmount = 0;
  if (taxMode === 'exclusive' && taxRate > 0) {
    taxAmount = taxableBase * taxRate / 100;
  } else if (taxMode === 'inclusive' && taxRate > 0) {
    taxAmount = taxableBase * taxRate / (100 + taxRate);
  }
  const total = taxableBase + taxAmount;

  // Distribute tax proportionally across line items.
  for (const line of lines) {
    const lineShare = subtotal > 0 ? line.lineSubtotal / subtotal : 0;
    line.taxAmount = taxableBase > 0 ? taxAmount * (line.lineSubtotal / taxableBase) : 0;
    line.taxAmount = Math.round(line.taxAmount * 100) / 100;
  }

  return { subtotal, discount, tax: Math.round(taxAmount * 100) / 100, total: Math.round(total * 100) / 100, lines };
}

/** Insert a bill row plus its snapshot items. `executor` is a pg client. */
async function insertBill(executor, salon, input, priced, status) {
  const inserted = await executor.query(
    `INSERT INTO bills
       (salon_id, customer_name, customer_phone, bill_date, customer_type,
        payment_method, subtotal, discount, total, notes, queue_number, status, tax_amount,
         payment_status, change_due, customer_id, idempotency_key)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
     RETURNING id`,
    [salon, input.customerName, input.customerPhone, input.billDate,
      input.customerType, input.paymentMethod, priced.subtotal, priced.discount,
      priced.total, input.notes, input.queueNumber, status, priced.tax,
      input.paymentStatus || 'pending', input.changeDue || 0,
      input.customerId ?? null, input.idempotency_key || null],
  );
  const billId = inserted.rows[0].id;
  for (const line of priced.lines) {
    await executor.query(
      `INSERT INTO bill_items (bill_id, item_type, item_id, name, price, quantity, tax_amount)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [billId, line.type, line.id, line.name, line.price, line.quantity, line.taxAmount],
    );
  }
  return billId;
}

/** Replace a bill's editable fields and items (used when a held bill updates). */
async function rewriteBill(executor, billId, input, priced) {
  await executor.query(
    `UPDATE bills
        SET customer_name = $2, customer_phone = $3, bill_date = $4,
            customer_type = $5, payment_method = $6, subtotal = $7,
            discount = $8, total = $9, notes = $10, queue_number = $11,
            tax_amount = $12, payment_status = COALESCE($13, payment_status),
            change_due = COALESCE($14, change_due),
            customer_id = COALESCE($15, customer_id)
      WHERE id = $1`,
    [billId, input.customerName, input.customerPhone, input.billDate,
      input.customerType, input.paymentMethod, priced.subtotal, priced.discount,
      priced.total, input.notes, input.queueNumber, priced.tax,
      input.paymentStatus, input.changeDue, input.customerId ?? null],
  );
  await executor.query('DELETE FROM bill_items WHERE bill_id = $1', [billId]);
  for (const line of priced.lines) {
    await executor.query(
      `INSERT INTO bill_items (bill_id, item_type, item_id, name, price, quantity, tax_amount)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [billId, line.type, line.id, line.name, line.price, line.quantity, line.taxAmount],
    );
  }
}

/** GET /api/v1/bills — every final bill with its line items, newest first. */
async function list(req, res) {
  const { rows } = await query(
    `${BILL_SELECT} WHERE b.salon_id = $1 AND b.status = 'final'
     ORDER BY b.bill_date DESC, b.id DESC`,
    [salonId(req)],
  );
  res.json({ bills: await Promise.all(rows.map(serializeBill)) });
}

/** GET /api/v1/bills/holds — held (draft) bills, oldest first (FIFO queue). */
async function listHolds(req, res) {
  const { rows } = await query(
    `${BILL_SELECT} WHERE b.salon_id = $1 AND b.status = 'draft'
     ORDER BY b.created_at ASC, b.id ASC`,
    [salonId(req)],
  );
  res.json({ holds: await Promise.all(rows.map(serializeBill)) });
}

/** GET /api/v1/bills/:id — one bill (draft or final) for resume/view. */
async function getById(req, res) {
  const billId = Number(req.params.id);
  if (!Number.isInteger(billId) || billId <= 0) {
    throw new ApiError(400, 'Invalid bill id.', { code: 'INVALID_BILL_ID' });
  }
  const { rows } = await query(
    `${BILL_SELECT} WHERE b.id = $1 AND b.salon_id = $2`,
    [billId, salonId(req)],
  );
  if (!rows[0]) throw new ApiError(404, 'Bill not found.', { code: 'BILL_NOT_FOUND' });
  res.json({ bill: await serializeBill(rows[0]) });
}

/** POST /api/v1/bills — save a final bill record (no payment is processed). */
/** Reject a customerId that does not belong to this salon (T19 dues link). */
async function assertCustomerInSalon(salon, customerId) {
  if (customerId == null) return;
  const { rows } = await query(
    'SELECT 1 FROM app_users WHERE id = $1 AND salon_id = $2',
    [customerId, salon],
  );
  if (!rows[0]) {
    throw new ApiError(400, 'Validation failed', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { customerId: 'Invalid customer.' },
    });
  }
}

/** T25 — deduct stock for a bill's retail product lines, exactly once.
 *  Caller holds the issuing transaction; the SALE:{billId} reference guard
 *  makes retries/replays no-ops. Shortages never block the sale — they are
 *  reported for the UI (visible shortage policy) and recorded on the
 *  movement trail. */
async function deductBillProducts(client, { salon, billId, lines, userId }) {
  const productLines = (lines || []).filter((line) => line.type === 'product');
  if (!productLines.length) return [];

  const alerts = [];
  for (const line of productLines) {
    const result = await deductUnits(client, {
      salon,
      productId: line.id,
      quantity: line.quantity,
      reference: `SALE:${billId}`,
      reason: 'Retail sale',
      userId,
    });
    if (result.missing > 0) {
      alerts.push({
        productId: result.productId,
        productName: line.name,
        requested: result.requested,
        deducted: result.deducted,
        missing: result.missing,
      });
    }
  }
  return alerts;
}

/** T18 — find a bill already stored under this salon's idempotency key. */
async function findByKey(salon, key) {
  const { rows } = await query(
    `${BILL_SELECT} WHERE b.salon_id = $1 AND b.idempotency_key = $2`,
    [salon, key],
  );
  return rows[0] || null;
}

/** T18 — replay response for a repeated (double-tap/retry) submission. */
async function replayKeyedBill(res, salon, key) {
  const winner = await findByKey(salon, key);
  if (winner) {
    res.json({ bill: await serializeBill(winner), idempotentReplay: true });
    return true;
  }
  return false;
}

async function create(req, res) {
  const input = validateBill(req.body);
  const salon = salonId(req);
  await assertCustomerInSalon(salon, input.customerId);

  // T18: a retried or double-tapped submission with the same idempotency
  // key replays the original bill instead of creating a second sale.
  if (input.idempotency_key
    && await replayKeyedBill(res, salon, input.idempotency_key)) {
    return;
  }

  const priced = await priceLines(salon, input);

  const client = await pool.connect();
  let billId;
  let stockAlerts = [];
  try {
    await client.query('BEGIN');
    billId = await insertBill(client, salon, input, priced, 'final');
    // T20: issued sale gets its stable receipt number in the same transaction.
    const receiptNumber = await assignReceiptNumber(client, salon);
    if (receiptNumber) {
      await client.query('UPDATE bills SET receipt_number = $1 WHERE id = $2', [receiptNumber, billId]);
    }
    // T25: retail lines deduct stock exactly once, in the same transaction
    // that issues the sale (reference SALE:{billId} guards retries).
    stockAlerts = await deductBillProducts(client, { salon, billId, lines: priced.lines, userId: req.user.id });
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    // Lost a race with a concurrent same-key submission: the UNIQUE
    // constraint on idempotency_key guarantees exactly one winner.
    if (err.code === '23505' && input.idempotency_key
      && await replayKeyedBill(res, salon, input.idempotency_key)) {
      return;
    }
    throw err;
  } finally {
    client.release();
  }

  const { rows } = await query(`${BILL_SELECT} WHERE b.id = $1`, [billId]);
  res.status(201).json({ bill: await serializeBill(rows[0]), stockAlerts });
}

/** POST /api/v1/bills/holds — hold the current form as a draft bill. */
async function hold(req, res) {
  const input = validateBill(req.body);
  const salon = salonId(req);
  await assertCustomerInSalon(salon, input.customerId);

  // T18: same replay guarantee as create — one hold per idempotency key.
  if (input.idempotency_key
    && await replayKeyedBill(res, salon, input.idempotency_key)) {
    return;
  }

  const priced = await priceLines(salon, input);

  const client = await pool.connect();
  let billId;
  try {
    await client.query('BEGIN');
    billId = await insertBill(client, salon, input, priced, 'draft');
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505' && input.idempotency_key
      && await replayKeyedBill(res, salon, input.idempotency_key)) {
      return;
    }
    throw err;
  } finally {
    client.release();
  }

  const { rows } = await query(`${BILL_SELECT} WHERE b.id = $1`, [billId]);
  res.status(201).json({ bill: await serializeBill(rows[0]) });
}

/** PUT /api/v1/bills/holds/:id — update a held bill (re-priced server-side). */
async function updateHold(req, res) {
  const billId = Number(req.params.id);
  if (!Number.isInteger(billId) || billId <= 0) {
    throw new ApiError(400, 'Invalid bill id.', { code: 'INVALID_BILL_ID' });
  }
  const input = validateBill(req.body);
  const salon = salonId(req);
  await assertCustomerInSalon(salon, input.customerId);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Lock the row so a concurrent finalize cannot interleave.
    const existing = await client.query(
      'SELECT status FROM bills WHERE id = $1 AND salon_id = $2 FOR UPDATE',
      [billId, salon],
    );
    if (!existing.rows[0]) {
      throw new ApiError(404, 'Bill not found.', { code: 'BILL_NOT_FOUND' });
    }
    if (existing.rows[0].status !== 'draft') {
      throw new ApiError(409, 'This bill is already saved and cannot be edited as a hold.', {
        code: 'BILL_NOT_A_HOLD',
      });
    }
    const priced = await priceLines(salon, input);
    await rewriteBill(client, billId, input, priced);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const { rows } = await query(`${BILL_SELECT} WHERE b.id = $1`, [billId]);
  res.json({ bill: await serializeBill(rows[0]) });
}

/**
 * POST /api/v1/bills/:id/finalize — resume a held bill into a final sale.
 *
 * With a body (the latest form state) the bill fields and items are updated
 * and finalized in one transaction ("resume, edit, save"). Without a body the
 * stored draft is finalized as-is. The status flip is a guarded UPDATE on the
 * same row, so resuming twice returns 409 and never creates a second sale.
 */
async function finalizeHold(req, res) {
  const billId = Number(req.params.id);
  if (!Number.isInteger(billId) || billId <= 0) {
    throw new ApiError(400, 'Invalid bill id.', { code: 'INVALID_BILL_ID' });
  }
  const salon = salonId(req);
  const hasBody = req.body && Object.keys(req.body).length > 0;
  const input = hasBody ? validateBill(req.body) : null;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query(
      'SELECT status FROM bills WHERE id = $1 AND salon_id = $2 FOR UPDATE',
      [billId, salon],
    );
    if (!existing.rows[0]) {
      throw new ApiError(404, 'Bill not found.', { code: 'BILL_NOT_FOUND' });
    }
    if (existing.rows[0].status !== 'draft') {
      throw new ApiError(409, 'This bill was already saved.', {
        code: 'BILL_ALREADY_FINAL',
      });
    }
    if (input) {
      const priced = await priceLines(salon, input);
      await rewriteBill(client, billId, input, priced);
    }
    // Guarded flip: only a draft row can become final, exactly once.
    const flipped = await client.query(
      `UPDATE bills SET status = 'final'
        WHERE id = $1 AND salon_id = $2 AND status = 'draft'
        RETURNING id`,
      [billId, salon],
    );
    if (!flipped.rowCount) {
      throw new ApiError(409, 'This bill was already saved.', {
        code: 'BILL_ALREADY_FINAL',
      });
    }
    // T20: the receipt number is assigned exactly when the sale is issued.
    const receiptNumber = await assignReceiptNumber(client, salon);
    if (receiptNumber) {
      await client.query('UPDATE bills SET receipt_number = $1 WHERE id = $2', [receiptNumber, billId]);
    }
    // T25: retail lines deduct stock when the held bill becomes final — the
    // guarded flip above already guarantees this runs exactly once.
    const { rows: productLines } = await client.query(
      `SELECT item_id, name, quantity FROM bill_items
        WHERE bill_id = $1 AND item_type = 'product' ORDER BY id`,
      [billId],
    );
    const stockAlerts = [];
    for (const line of productLines) {
      const result = await deductUnits(client, {
        salon,
        productId: line.item_id,
        quantity: line.quantity,
        reference: `SALE:${billId}`,
        reason: 'Retail sale',
        userId: req.user.id,
      });
      if (result.missing > 0) {
        stockAlerts.push({
          productId: String(line.item_id),
          productName: line.name,
          requested: result.requested,
          deducted: result.deducted,
          missing: result.missing,
        });
      }
    }
    await client.query('COMMIT');

    const { rows } = await query(`${BILL_SELECT} WHERE b.id = $1`, [billId]);
    return res.json({ bill: await serializeBill(rows[0]), stockAlerts });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** POST /api/v1/bills/:id/payments — record a payment for a bill.
 *
 * Records a payment method + amount for a bill. Multiple payments can be
 * recorded for a single bill (split payments: cash + UPI, cash + card, etc.).
 * Body: { method: 'cash'|'card'|'upi', amount: number, reference?: string }
 */
async function recordPayment(req, res) {
  const billId = Number(req.params.id);
  if (!Number.isInteger(billId) || billId <= 0) {
    throw new ApiError(400, 'Invalid bill id.', { code: 'INVALID_BILL_ID' });
  }
  const id = salonId(req);
  const { method, amount, reference } = req.body || {};
  if (!method || !['cash', 'card', 'upi'].includes(method)) {
    throw new ApiError(400, 'Invalid payment method.', { code: 'INVALID_PAYMENT_METHOD' });
  }
  const amountNum = Number(amount);
  if (!Number.isInteger(amountNum) && !Number.isFinite(amountNum) || amountNum <= 0) {
    throw new ApiError(400, 'Invalid amount.', { code: 'INVALID_AMOUNT' });
  }

  // T18: optional idempotency key so a retried payment attempt replays the
  // original payment instead of recording it twice.
  const idempotencyKeyRaw = req.body?.idempotency_key;
  const idempotencyKey = typeof idempotencyKeyRaw === 'string' && idempotencyKeyRaw.trim()
    ? idempotencyKeyRaw.trim()
    : null;
  if (idempotencyKey && idempotencyKey.length > 255) {
    throw new ApiError(400, 'Idempotency key must be 255 characters or fewer.', {
      code: 'INVALID_IDEMPOTENCY_KEY',
    });
  }
  if (idempotencyKey) {
    const { rows: existingPayments } = await query(
      `SELECT id, bill_id, method, amount, status FROM bill_payments
        WHERE idempotency_key = $1`,
      [idempotencyKey],
    );
    if (existingPayments[0]) {
      const existing = existingPayments[0];
      const { rows: billRows } = await query(
        'SELECT payment_status FROM bills WHERE id = $1 AND salon_id = $2',
        [existing.bill_id, id],
      );
      res.json({
        payment: {
          id: String(existing.id),
          salon_id: id,
          bill_id: String(existing.bill_id),
          method: existing.method,
          amount: Number(existing.amount),
          status: existing.status,
        },
        bill: {
          id: Number(existing.bill_id),
          paymentStatus: billRows[0] ? billRows[0].payment_status : null,
        },
        idempotentReplay: true,
      });
      return;
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Verify bill exists and belongs to this salon.
    const { rows } = await client.query(
      'SELECT id, status, total, payment_status FROM bills WHERE id = $1 AND salon_id = $2 FOR UPDATE',
      [billId, id]
    );
    if (!rows[0]) {
      throw new ApiError(404, 'Bill not found.', { code: 'BILL_NOT_FOUND' });
    }
    const bill = rows[0];

    // Insert payment record. T17: cash and card are collected at the
    // counter, so recording them confirms immediately. UPI stays pending
    // until manually confirmed (a QR display is never a payment).
    const paymentState = method === 'upi' ? 'pending' : 'confirmed';
    let paymentId;
    try {
      const { rows: paymentRows } = await client.query(
        `INSERT INTO bill_payments (bill_id, method, amount, status, paid_at, idempotency_key)
         VALUES ($1, $2, $3, $4, CASE WHEN $4 = 'pending' THEN NULL ELSE now() END, $5)
         RETURNING id`,
        [billId, method, amountNum, paymentState, idempotencyKey]
      );
      paymentId = paymentRows[0].id;
    } catch (err) {
      // T18: lost a same-key race — the UNIQUE constraint guarantees one winner.
      if (err.code === '23505' && idempotencyKey) {
        await client.query('ROLLBACK');
        const { rows: winner } = await query(
          `SELECT id, bill_id, method, amount, status FROM bill_payments
            WHERE idempotency_key = $1`,
          [idempotencyKey],
        );
        if (winner[0]) {
          res.json({
            payment: {
              id: String(winner[0].id),
              salon_id: id,
              bill_id: String(winner[0].bill_id),
              method: winner[0].method,
              amount: Number(winner[0].amount),
              status: winner[0].status,
            },
            bill: { id: billId, paymentStatus: bill.payment_status },
            idempotentReplay: true,
          });
          return;
        }
      }
      throw err;
    }

    // T17 fix: settlement is based on ALL confirmed payments for the bill
    // (previously only the current payment counted, so split tenders like
    // ₹200 cash + ₹450 UPI never settled a ₹650 bill).
    const { rows: paidRows } = await client.query(
      `SELECT COALESCE(SUM(amount), 0) as total_paid FROM bill_payments
       WHERE bill_id = $1 AND status = 'confirmed'`,
      [billId]
    );
    const totalPaid = Number(paidRows[0].total_paid);

    // Determine new bill payment status.
    const billPaymentStatus = totalPaid >= Number(bill.total) ? 'confirmed' : 'pending';

    // Update bill payment status.
    await client.query(
      'UPDATE bills SET payment_status = $1 WHERE id = $2',
      [billPaymentStatus, billId]
    );

    await client.query('COMMIT');
    res.status(201).json({
      payment: {
        id: String(paymentId),
        salon_id: id,
        bill_id: billId,
        method,
        amount: amountNum,
        status: paymentState,
      },
      bill: {
        id: billId,
        paymentStatus: billPaymentStatus,
        totalPaid,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** DELETE /api/v1/bills/:id — discard a hold or delete a final bill. */
async function remove(req, res) {
  const billId = Number(req.params.id);
  if (!Number.isInteger(billId) || billId <= 0) {
    throw new ApiError(400, 'Invalid bill id.', { code: 'INVALID_BILL_ID' });
  }
  const salon = salonId(req);

  // T21: issued (final) bills are the owner's records — deleting one would
  // break history, payments, receipts and reconciliation. They are corrected
  // through refunds (POST /bills/:id/refunds) instead. Drafts are still
  // discarded here, which is a cancellation, not a reversal.
  const { rows } = await query(
    'SELECT status FROM bills WHERE id = $1 AND salon_id = $2',
    [billId, salon],
  );
  if (!rows[0]) throw new ApiError(404, 'Bill not found.', { code: 'BILL_NOT_FOUND' });
  if (rows[0].status === 'final') {
    throw new ApiError(409, 'Issued sales cannot be deleted — record a refund instead.', {
      code: 'BILL_FINAL_USE_REFUNDS',
    });
  }

  const { rowCount } = await query('DELETE FROM bills WHERE id = $1 AND salon_id = $2', [billId, salon]);
  if (!rowCount) throw new ApiError(404, 'Bill not found.', { code: 'BILL_NOT_FOUND' });
  res.json({ message: 'Bill deleted.' });
}

/** Shared T17 payment-state transition (confirm / fail).
 *
 * Only a pending payment moves; the transition is idempotent (repeating it
 * returns the current state) and the bill's payment_status is recomputed
 * from ALL confirmed payments, so a failed or pending UPI leaves the
 * outstanding balance visible.
 */
async function transitionPayment(req, res, targetStatus) {
  const billId = Number(req.params.id);
  const paymentId = Number(req.params.paymentId);
  if (!Number.isInteger(billId) || billId <= 0
    || !Number.isInteger(paymentId) || paymentId <= 0) {
    throw new ApiError(400, 'Invalid id.', { code: 'INVALID_ID' });
  }
  const id = salonId(req);

  const { rows: billRows } = await query(
    'SELECT id, total FROM bills WHERE id = $1 AND salon_id = $2',
    [billId, id],
  );
  if (!billRows[0]) {
    throw new ApiError(404, 'Bill not found.', { code: 'BILL_NOT_FOUND' });
  }
  const { rows: paymentRows } = await query(
    `SELECT id, bill_id, method, amount, status FROM bill_payments
      WHERE id = $1 AND bill_id = $2`,
    [paymentId, billId],
  );
  if (!paymentRows[0]) {
    throw new ApiError(404, 'Payment not found.', { code: 'PAYMENT_NOT_FOUND' });
  }

  // Idempotent flip: only a pending payment moves to the target status.
  await query(
    `UPDATE bill_payments
        SET status = $2,
            paid_at = CASE WHEN $2 = 'confirmed' THEN now() ELSE paid_at END
      WHERE id = $1 AND status = 'pending'`,
    [paymentId, targetStatus],
  );

  const { rows: confirmedRows } = await query(
    `SELECT COALESCE(SUM(amount), 0) AS total_confirmed
       FROM bill_payments
      WHERE bill_id = $1 AND status = 'confirmed'`,
    [billId],
  );
  const totalConfirmed = Number(confirmedRows[0].total_confirmed);
  const paymentStatus = totalConfirmed >= Number(billRows[0].total) ? 'confirmed' : 'pending';
  await query('UPDATE bills SET payment_status = $1 WHERE id = $2', [paymentStatus, billId]);

  const { rows: payment } = await query(
    `SELECT id, bill_id, method, amount, status, paid_at FROM bill_payments WHERE id = $1`,
    [paymentId],
  );
  res.json({
    payment: {
      id: String(payment[0].id),
      bill_id: String(payment[0].bill_id),
      method: payment[0].method,
      amount: Number(payment[0].amount),
      status: payment[0].status,
      paidAt: payment[0].paid_at,
    },
    bill: { id: billId, paymentStatus },
  });
}

/** POST /api/v1/bills/:id/payments/:paymentId/confirm — T17.
 *
 * Manually confirms a recorded payment (e.g. a UPI transfer the staff
 * verified in their payment app). Until confirmed, a payment leaves the
 * bill visibly pending; only the remaining amount should be retried.
 */
async function confirmPayment(req, res) {
  return transitionPayment(req, res, 'confirmed');
}

/** POST /api/v1/bills/:id/payments/:paymentId/fail — T17.
 *
 * Marks a pending payment as failed (e.g. UPI declined at the customer's
 * end). The bill keeps its visible outstanding balance for retry.
 */
async function failPayment(req, res) {
  return transitionPayment(req, res, 'failed');
}

/** GET /api/v1/bills/:id/receipt — T20.
 *
 * The immutable receipt snapshot: every rendering path (preview, thermal
 * print, PDF, share) uses this one payload, built only from stored data.
 * Reading it never changes anything, so reprinting keeps the original and
 * a failed print or cancelled share can simply be retried.
 *
 * Only approved details are included: salon business identity, bill lines
 * with issued-time prices, tax, payments and the balance. The customer's
 * phone number is deliberately NOT part of the receipt (privacy default;
 * see T34).
 */
async function receipt(req, res) {
  const billId = Number(req.params.id);
  if (!Number.isInteger(billId) || billId <= 0) {
    throw new ApiError(400, 'Invalid bill id.', { code: 'INVALID_BILL_ID' });
  }
  const id = salonId(req);

  // Scoped lookup first — a bill from another salon is a 404, never data.
  const { rows: billRows } = await query(
    `${BILL_SELECT} WHERE b.id = $1 AND b.salon_id = $2`,
    [billId, id],
  );
  const bill = billRows[0];
  if (!bill) {
    throw new ApiError(404, 'Bill not found.', { code: 'BILL_NOT_FOUND' });
  }
  if (bill.status !== 'final') {
    throw new ApiError(409, 'This bill is not an issued sale yet.', {
      code: 'BILL_NOT_FINAL',
    });
  }

  const [itemsResult, paymentsResult, salonResult, settingsResult] = await Promise.all([
    query(
      `SELECT item_type, name, price, quantity, tax_amount
         FROM bill_items WHERE bill_id = $1 ORDER BY id`,
      [billId],
    ),
    query(
      `SELECT method, amount, status, paid_at
         FROM bill_payments WHERE bill_id = $1 ORDER BY id`,
      [billId],
    ),
    query('SELECT name, phone, address, city, state, pincode FROM salons WHERE id = $1', [id]),
    query('SELECT invoice_prefix FROM salon_settings WHERE salon_id = $1', [id]),
  ]);

  const payments = paymentsResult.rows.map((row) => ({
    method: row.method,
    amount: num(row.amount),
    status: row.status,
    paidAt: row.paid_at,
  }));
  const confirmedTotal = payments
    .filter((p) => p.status === 'confirmed')
    .reduce((sum, p) => sum + p.amount, 0);
  const total = num(bill.total);
  const salon = salonResult.rows[0] || {};

  res.json({
    receipt: {
      receiptNumber: bill.receipt_number || null,
      issuedAt: bill.created_at instanceof Date ? bill.created_at.toISOString() : String(bill.created_at),
      billDate: isoDay(bill.bill_date),
      salon: {
        name: salon.name || null,
        phone: salon.phone || null,
        address: salon.address || null,
        city: salon.city || null,
        state: salon.state || null,
        pincode: salon.pincode || null,
        invoicePrefix: (settingsResult.rows[0]?.invoice_prefix || 'SD').trim(),
      },
      customerName: bill.customer_name || null,
      items: itemsResult.rows.map((row) => ({
        name: row.name,
        price: num(row.price),
        quantity: Number(row.quantity),
        tax: num(row.tax_amount),
      })),
      subtotal: num(bill.subtotal),
      discount: num(bill.discount),
      tax: num(bill.tax_amount),
      total,
      changeDue: num(bill.change_due),
      payments,
      confirmedTotal: Math.round(confirmedTotal * 100) / 100,
      // What the customer still owes on this bill (0 once settled).
      balanceDue: Math.max(0, Math.round((total - confirmedTotal) * 100) / 100),
      paymentStatus: bill.payment_status,
    },
  });
}

module.exports = {
  list,
  listHolds,
  getById,
  create,
  hold,
  updateHold,
  finalizeHold,
  recordPayment,
  confirmPayment,
  failPayment,
  receipt,
  remove,
};