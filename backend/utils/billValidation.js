// Validation for /api/v1/bills (JSON bodies).
const { fail } = require('./servicesValidation');

const CUSTOMER_TYPES = ['women', 'men', 'child'];
const PAYMENT_METHODS = ['cash', 'card', 'upi'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function str(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** Parse an optional [{ id, quantity }] selection list. */
function parseSelection(raw, fieldErrors, key, invalidMessage) {
  const items = [];
  if (raw === undefined || raw === null || raw === '') return items;
  if (!Array.isArray(raw)) {
    fieldErrors[key] = invalidMessage;
    return items;
  }
  for (const entry of raw) {
    const id = Number(entry?.id);
    const quantity = entry?.quantity === undefined ? 1 : Number(entry.quantity);
    if (!Number.isInteger(id) || id <= 0) {
      fieldErrors[key] = invalidMessage;
      return items;
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      fieldErrors[key] = 'Invalid quantity.';
      return items;
    }
    if (!items.some((item) => item.id === id)) items.push({ id, quantity });
  }
  return items;
}

/** Validate a bill create payload. */
function validateBill(body = {}) {
  const fieldErrors = {};

  const customerType = str(body.customerType) || 'women';
  if (!CUSTOMER_TYPES.includes(customerType)) {
    fieldErrors.customerType = 'Choose a customer type.';
  }

  const billDate = str(body.billDate);
  if (!DATE_RE.test(billDate)) fieldErrors.billDate = 'Choose a valid date.';

  const paymentMethod = str(body.paymentMethod) || 'cash';
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    fieldErrors.paymentMethod = 'Choose a payment method.';
  }

  const services = parseSelection(body.services, fieldErrors, 'services', 'Invalid service selection.');
  const addons = parseSelection(body.addons, fieldErrors, 'addons', 'Invalid add-on selection.');
  // T25: retail product lines (stock deducts when the bill becomes final).
  const products = parseSelection(body.products, fieldErrors, 'products', 'Invalid product selection.');
  // Promotional offers.
  const offers = parseSelection(body.offers, fieldErrors, 'offers', 'Invalid offer selection.');
  // Service bundles / packages.
  const packages = parseSelection(body.packages, fieldErrors, 'packages', 'Invalid package selection.');
  if (!services.length && !addons.length && !products.length && !offers.length && !packages.length && !fieldErrors.services) {
    fieldErrors.services = 'Select at least one service, add-on, product, offer or package.';
  }

  const discountRaw = Number(body.discount ?? 0);
  let discount = 0;
  if (!Number.isFinite(discountRaw) || discountRaw < 0) {
    fieldErrors.discount = 'Discount must be zero or more.';
  } else {
    discount = discountRaw;
  }

  const customerName = str(body.customerName);
  if (customerName.length > 120) fieldErrors.customerName = 'Customer name is too long.';
  const customerPhone = str(body.customerPhone);
  if (customerPhone && !/^\+?\d{4,20}$/.test(customerPhone.replace(/[^\d+]/g, ''))) {
    fieldErrors.customerPhone = 'Enter a valid phone number.';
  }

  const notes = str(body.notes);
  if (notes.length > 500) fieldErrors.notes = 'Notes are too long.';

  const queueNumberRaw = Number(body.queueNumber);
  let queueNumber = null;
  if (body.queueNumber !== undefined && body.queueNumber !== null && body.queueNumber !== '') {
    if (!Number.isInteger(queueNumberRaw) || queueNumberRaw < 1) {
      fieldErrors.queueNumber = 'Queue number must be a positive whole number.';
    } else {
      queueNumber = queueNumberRaw;
    }
  }

  const idempotencyKey = str(body.idempotency_key);
  if (idempotencyKey && idempotencyKey.length > 255) {
    fieldErrors.idempotency_key = 'Idempotency key must be 255 characters or fewer.';
  }

  // T17: change due for exact-cash collection ("received ₹700 for a ₹650
  // bill shows ₹50 change"). Optional; only written when provided so held
  // -bill updates never reset it.
  let changeDue;
  if (body.changeDue !== undefined && body.changeDue !== null && body.changeDue !== '') {
    const changeDueRaw = Number(body.changeDue);
    if (!Number.isFinite(changeDueRaw) || changeDueRaw < 0) {
      fieldErrors.changeDue = 'Change due must be zero or more.';
    } else {
      changeDue = Math.round(changeDueRaw * 100) / 100;
    }
  }

  // Optional link to an identified customer for dues/credit tracking (T19).
  // Guest bills simply omit it.
  let customerId = null;
  if (body.customerId !== undefined && body.customerId !== null && body.customerId !== '') {
    const customerIdNum = Number(body.customerId);
    if (!Number.isInteger(customerIdNum) || customerIdNum <= 0) {
      fieldErrors.customerId = 'Invalid customer.';
    } else {
      customerId = customerIdNum;
    }
  }

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return {
    customerType,
    billDate,
    paymentMethod,
    services,
    addons,
    products,
    offers,
    packages,
    discount,
    customerName: customerName || null,
    customerPhone: customerPhone || null,
    notes: notes || null,
    queueNumber,
    changeDue,
    customerId,
    idempotency_key: idempotencyKey || null,
  };
}

module.exports = { validateBill, CUSTOMER_TYPES, PAYMENT_METHODS };