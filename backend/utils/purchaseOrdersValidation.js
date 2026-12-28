// Validation for POST/PATCH /api/v1/inventory/purchase-orders.
// Requests are multipart/form-data; `items` is a JSON array such as
// [{"productId":"1","quantity":12,"unitPrice":900}]. Product names, SKUs,
// barcodes and units are snapshotted from the catalog by the controller.
const { fail } = require('./servicesValidation');

const STATUSES = ['draft', 'pending', 'partially_received', 'completed', 'cancelled'];
const CLIENT_STATUSES = ['draft', 'pending', 'cancelled'];
const PAYMENT_TERMS = [
  'Net 30 Days', 'Net 15 Days', 'Net 45 Days', 'Net 60 Days',
  'Due on Receipt', 'Advance Payment',
];
const DELIVERY_METHODS = ['Standard Delivery', 'Express Delivery', 'Store Pickup'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function str(body, key) {
  return typeof body[key] === 'string' ? body[key].trim() : '';
}

function has(body, key) {
  return Object.prototype.hasOwnProperty.call(body, key);
}

function parseDate(fieldErrors, key, raw, label) {
  if (!DATE_RE.test(raw)) {
    fieldErrors[key] = `Choose a valid ${label}.`;
    return null;
  }
  return raw;
}

/** Parse and validate the line items JSON field. */
function parseItems(body, fieldErrors, { optional = false }) {
  if (!has(body, 'items')) return optional ? undefined : [];
  const raw = str(body, 'items');
  let parsed;
  try {
    parsed = raw ? JSON.parse(raw) : [];
  } catch (_err) {
    parsed = null;
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    fieldErrors.items = 'Add at least one product to the purchase order.';
    return [];
  }
  const items = [];
  const seen = new Set();
  for (const entry of parsed) {
    const productId = Number(entry?.productId);
    const quantity = Number(entry?.quantity);
    const unitPrice = entry?.unitPrice === undefined || entry?.unitPrice === '' || entry?.unitPrice === null
      ? null
      : Number(entry.unitPrice);
    if (!Number.isInteger(productId) || productId <= 0) {
      fieldErrors.items = 'Choose a valid product.';
      return [];
    }
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 999999) {
      fieldErrors.items = 'Quantity must be a whole number greater than zero.';
      return [];
    }
    if (unitPrice !== null && (!Number.isFinite(unitPrice) || unitPrice < 0)) {
      fieldErrors.items = 'Unit price must be 0 or more.';
      return [];
    }
    if (seen.has(productId)) {
      fieldErrors.items = 'Each product can appear only once in a purchase order.';
      return [];
    }
    seen.add(productId);
    items.push({ productId, quantity, unitPrice });
  }
  return items;
}

function checkFields(fieldErrors, body, patch, { requireAll, allowAnyStatus }) {
  if (requireAll || has(body, 'poNumber')) {
    patch.poNumber = str(body, 'poNumber').toUpperCase();
    if (patch.poNumber.length < 1 || patch.poNumber.length > 24) {
      fieldErrors.poNumber = 'Enter the PO number (1–24 characters).';
    }
  }
  if (requireAll || has(body, 'poDate')) {
    patch.poDate = parseDate(fieldErrors, 'poDate', str(body, 'poDate'), 'PO date');
  }
  if (requireAll || has(body, 'expectedDate')) {
    patch.expectedDate = parseDate(fieldErrors, 'expectedDate', str(body, 'expectedDate'), 'expected delivery date');
  }
  if (patch.poDate && patch.expectedDate && patch.expectedDate < patch.poDate) {
    fieldErrors.expectedDate = 'Expected delivery must be on or after the PO date.';
  }
  if (requireAll || has(body, 'supplier')) {
    patch.supplier = str(body, 'supplier');
    if (patch.supplier.length < 1 || patch.supplier.length > 120) {
      fieldErrors.supplier = 'Choose a supplier.';
    }
  }
  if (requireAll || has(body, 'billingLocation')) {
    patch.billingLocation = str(body, 'billingLocation') || 'Main Branch, Pune';
    if (patch.billingLocation.length > 120) {
      fieldErrors.billingLocation = 'Billing location must be 120 characters or fewer.';
    }
  }
  if (requireAll || has(body, 'status')) {
    patch.status = str(body, 'status') || 'pending';
    const allowed = allowAnyStatus ? STATUSES : CLIENT_STATUSES;
    if (!allowed.includes(patch.status)) fieldErrors.status = 'Invalid PO status.';
  }
  if (requireAll || has(body, 'paymentTerms')) {
    patch.paymentTerms = str(body, 'paymentTerms') || 'Net 30 Days';
    if (!PAYMENT_TERMS.includes(patch.paymentTerms)) {
      fieldErrors.paymentTerms = 'Choose valid payment terms.';
    }
  }
  if (requireAll || has(body, 'deliveryMethod')) {
    patch.deliveryMethod = str(body, 'deliveryMethod') || 'Standard Delivery';
    if (!DELIVERY_METHODS.includes(patch.deliveryMethod)) {
      fieldErrors.deliveryMethod = 'Choose a delivery method.';
    }
  }
  if (requireAll || has(body, 'notes')) {
    patch.notes = str(body, 'notes') || null;
    if ((patch.notes || '').length > 300) {
      fieldErrors.notes = 'Notes must be 300 characters or fewer.';
    }
  }
}

function validateCreateOrder(body = {}) {
  const fieldErrors = {};
  const patch = {};
  checkFields(fieldErrors, body, patch, { requireAll: true, allowAnyStatus: false });
  patch.items = parseItems(body, fieldErrors, { optional: false });
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return patch;
}

function validateUpdateOrder(body = {}) {
  const fieldErrors = {};
  const patch = {};
  checkFields(fieldErrors, body, patch, { requireAll: false, allowAnyStatus: true });
  const items = parseItems(body, fieldErrors, { optional: true });
  if (items !== undefined) patch.items = items;
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return patch;
}

/** Optional partial receipt body: { items?: [{ productId, quantity }] }. */
function validateReceive(body = {}) {
  const fieldErrors = {};
  const items = body && Array.isArray(body.items) ? body.items : null;

  // T26: replay-safe receipt reference + explicit over-receipt handling.
  const receiptRef = typeof body?.receiptRef === 'string' && body.receiptRef.trim()
    ? body.receiptRef.trim()
    : null;
  if (receiptRef && receiptRef.length > 60) {
    fieldErrors.receiptRef = 'Receipt reference must be 60 characters or fewer.';
  }
  const allowOverReceipt = body?.allowOverReceipt === true;
  const note = typeof body?.note === 'string' && body.note.trim()
    ? body.note.trim()
    : null;
  if (note && note.length > 300) {
    fieldErrors.note = 'Note must be 300 characters or fewer.';
  }

  if (!items) {
    if (Object.keys(fieldErrors).length) fail(fieldErrors);
    return { items: null, receiptRef, allowOverReceipt, note };
  }
  const parsed = [];
  for (const entry of items) {
    const productId = Number(entry?.productId);
    const quantity = Number(entry?.quantity);
    if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
      fieldErrors.items = 'Choose valid items and quantities to receive.';
      break;
    }
    parsed.push({ productId, quantity });
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { items: parsed, receiptRef, allowOverReceipt, note };
}

/** POST /api/v1/inventory/products/:id/stock-in — T26 simple shortcut. */
function validateStockIn(body = {}) {
  const fieldErrors = {};
  const quantity = Number(body?.quantity);
  if (!Number.isInteger(quantity) || quantity <= 0) {
    fieldErrors.quantity = 'Enter the received quantity (whole number, 1 or more).';
  }
  let reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
  if (reason.length > 100) {
    fieldErrors.reason = 'Reason must be 100 characters or fewer.';
  }
  if (!reason) reason = 'Stock In';
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { quantity, reason };
}

module.exports = {
  validateCreateOrder,
  validateUpdateOrder,
  validateReceive,
  validateStockIn,
  STATUSES,
  PAYMENT_TERMS,
  DELIVERY_METHODS,
};