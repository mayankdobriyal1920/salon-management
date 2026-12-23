const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateCreateSupplier,
  validateUpdateSupplier,
} = require('../utils/suppliersValidation');
const { deleteImageByUrl, uploadDocument } = require('../utils/storage');

// Supplier profiles used by purchase orders and inventory products.
// Optional attachments (PDF/JPG/PNG, up to 10 MB) live in R2.

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);
const STATUS_LABEL = {
  active: 'Active',
  on_hold: 'On Hold',
  inactive: 'Inactive',
  draft: 'Draft',
};

const SUPPLIER_COLUMNS = `
  id, salon_id, supplier_code, name, type, status, category,
  contact, phone, email, billing_address, same_as_billing, shipping_address,
  gstin, pan, payment_terms, credit_limit, delivery_lead_days,
  currency, notes, attachment_url, created_at, updated_at`;

function serializeSupplier(row) {
  return {
    id: String(row.id),
    code: row.supplier_code,
    name: row.name,
    type: row.type,
    status: STATUS_LABEL[row.status] || row.status,
    storedStatus: row.status,
    category: row.category,
    contact: row.contact,
    phone: row.phone,
    email: row.email,
    billingAddress: row.billing_address,
    sameAsBilling: row.same_as_billing,
    shippingAddress: row.shipping_address,
    location: row.billing_address,
    gstin: row.gstin,
    pan: row.pan,
    paymentTerms: row.payment_terms,
    creditLimit: num(row.credit_limit),
    deliveryLeadDays: row.delivery_lead_days,
    currency: row.currency,
    notes: row.notes ?? '',
    attachmentUrl: row.attachment_url,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ''),
  };
}

function parseSupplierId(raw) {
  const supplierId = Number(raw);
  if (!Number.isInteger(supplierId) || supplierId <= 0) {
    throw new ApiError(400, 'Invalid supplier id.', { code: 'INVALID_SUPPLIER_ID' });
  }
  return supplierId;
}

/** GET /api/v1/inventory/suppliers */
async function list(req, res) {
  const { rows } = await query(
    `SELECT ${SUPPLIER_COLUMNS} FROM suppliers
      WHERE salon_id = $1
      ORDER BY created_at DESC, id DESC`,
    [salonId(req)],
  );
  res.json({ suppliers: rows.map(serializeSupplier) });
}

function duplicateError(err) {
  if (err.code !== '23505') return;
  const byCode = err.constraint === 'suppliers_salon_code_key';
  const byGstin = err.constraint === 'suppliers_salon_gstin_key';
  const message = byCode
    ? 'A supplier with this code already exists.'
    : byGstin
      ? 'A supplier with this GSTIN already exists.'
      : 'A supplier with this name already exists.';
  const key = byCode ? 'supplierCode' : byGstin ? 'gstin' : 'name';
  throw new ApiError(409, message, {
    code: 'SUPPLIER_DUPLICATE',
    fieldErrors: { [key]: message },
  });
}

const COLUMN_BY_FIELD = {
  supplierCode: 'supplier_code',
  name: 'name',
  type: 'type',
  status: 'status',
  category: 'category',
  contact: 'contact',
  phone: 'phone',
  email: 'email',
  billingAddress: 'billing_address',
  sameAsBilling: 'same_as_billing',
  shippingAddress: 'shipping_address',
  gstin: 'gstin',
  pan: 'pan',
  paymentTerms: 'payment_terms',
  creditLimit: 'credit_limit',
  deliveryLeadDays: 'delivery_lead_days',
  currency: 'currency',
  notes: 'notes',
};

// POST /api/v1/inventory/suppliers — multipart: all profile fields + optional
// `attachment` (documentUpload: PDF/JPG/PNG up to 10 MB).
async function create(req, res) {
  const input = validateCreateSupplier(req.body);
  const salon = salonId(req);

  let attachmentUrl = null;
  if (req.file) {
    const uploaded = await uploadDocument({
      folder: 'suppliers',
      salonId: salon,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      originalName: req.file.originalname,
    });
    attachmentUrl = uploaded.url;
  }

  const columns = ['salon_id'];
  const placeholders = ['$1'];
  const values = [salon];
  for (const [field, column] of Object.entries(COLUMN_BY_FIELD)) {
    if (input[field] !== undefined) {
      values.push(input[field]);
      columns.push(column);
      placeholders.push(`$${values.length}`);
    }
  }
  values.push(attachmentUrl);
  columns.push('attachment_url');
  placeholders.push(`$${values.length}`);

  try {
    const { rows } = await query(
      `INSERT INTO suppliers (${columns.join(', ')})
       VALUES (${placeholders.join(', ')})
       RETURNING ${SUPPLIER_COLUMNS}`,
      values,
    );
    res.status(201).json({ supplier: serializeSupplier(rows[0]) });
  } catch (err) {
    duplicateError(err);
    throw err;
  }
}

// PATCH /api/v1/inventory/suppliers/:id — partial edit; a new attachment
// replaces the old one in R2; `removeAttachment=true` clears it.
async function update(req, res) {
  const supplierId = parseSupplierId(req.params.id);
  const salon = salonId(req);
  const patch = validateUpdateSupplier(req.body);

  const { rows: existingRows } = await query(
    'SELECT id, attachment_url FROM suppliers WHERE id = $1 AND salon_id = $2',
    [supplierId, salon],
  );
  const existing = existingRows[0];
  if (!existing) {
    throw new ApiError(404, 'Supplier not found.', { code: 'SUPPLIER_NOT_FOUND' });
  }

  let newAttachmentUrl;
  if (req.file) {
    const uploaded = await uploadDocument({
      folder: 'suppliers',
      salonId: salon,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      originalName: req.file.originalname,
    });
    newAttachmentUrl = uploaded.url;
  }

  const sets = [];
  const values = [];
  for (const [field, column] of Object.entries(COLUMN_BY_FIELD)) {
    if (patch[field] !== undefined) {
      values.push(patch[field]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (newAttachmentUrl) {
    values.push(newAttachmentUrl);
    sets.push(`attachment_url = $${values.length}`);
  } else if (patch.removeAttachment && existing.attachment_url) {
    values.push(null);
    sets.push(`attachment_url = $${values.length}`);
  }

  if (!sets.length) {
    const { rows: current } = await query(
      `SELECT ${SUPPLIER_COLUMNS} FROM suppliers WHERE id = $1 AND salon_id = $2`,
      [supplierId, salon],
    );
    return res.json({ supplier: serializeSupplier(current[0]) });
  }

  values.push(supplierId, salon);
  let updatedRow;
  try {
    const { rows } = await query(
      `UPDATE suppliers SET ${sets.join(', ')}, updated_at = now()
        WHERE id = $${values.length - 1} AND salon_id = $${values.length}
        RETURNING ${SUPPLIER_COLUMNS}`,
      values,
    );
    updatedRow = rows[0];
  } catch (err) {
    duplicateError(err);
    throw err;
  }

  if (newAttachmentUrl && existing.attachment_url) {
    await deleteImageByUrl(existing.attachment_url).catch(() => {});
  } else if (patch.removeAttachment && existing.attachment_url) {
    await deleteImageByUrl(existing.attachment_url).catch(() => {});
  }

  res.json({ supplier: serializeSupplier(updatedRow) });
}

/** DELETE /api/v1/inventory/suppliers/:id */
async function remove(req, res) {
  const supplierId = parseSupplierId(req.params.id);
  const salon = salonId(req);
  const { rows: existing } = await query(
    'SELECT attachment_url FROM suppliers WHERE id = $1 AND salon_id = $2',
    [supplierId, salon],
  );
  if (!existing[0]) {
    throw new ApiError(404, 'Supplier not found.', { code: 'SUPPLIER_NOT_FOUND' });
  }
  await query('DELETE FROM suppliers WHERE id = $1 AND salon_id = $2', [supplierId, salon]);
  if (existing[0].attachment_url) {
    await deleteImageByUrl(existing[0].attachment_url).catch(() => {});
  }
  res.json({ message: 'Supplier deleted.' });
}

module.exports = { list, create, update, remove };