const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateCreateProduct,
  validateUpdateProduct,
  validateAdjustment,
  validateCount,
  validateRecipe,
} = require('../utils/inventoryValidation');
const { deleteImageByUrl, uploadImage } = require('../utils/storage');

// Inventory products + stock movement audit trail. Every write is scoped to
// the salon from the JWT; SKUs and image cleanup follow the services pattern.

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);

const PRODUCT_COLUMNS = `
  p.id, p.name, p.sku, p.barcode, p.category, p.sub_category, p.brand,
  p.quantity, p.unit, p.reorder_level, p.reorder_quantity,
  p.unit_cost, p.selling_price, p.tax_rate,
  to_char(p.expiry_date, 'YYYY-MM-DD') AS expiry_date,
  p.supplier, p.description, p.track_inventory, p.expiry_applicable,
  p.shelf_life_days, p.batch_tracking, p.notes, p.image_url, p.is_draft,
  p.usage_type, p.content_quantity, p.content_unit, p.pack_size,
  -- T25: partial content consumed by services (derived, never stored).
  COALESCE((SELECT SUM(-m.content_change) FROM inventory_movements m
             WHERE m.product_id = p.id AND m.content_change < 0), 0) AS partial_consumed,
  p.created_at, p.updated_at`;

function serializeProduct(row) {
  const quantity = Number(row.quantity);
  const contentQuantity = row.content_quantity == null ? null : Number(row.content_quantity);
  const packSize = Number(row.pack_size ?? 1);
  return {
    id: String(row.id),
    name: row.name,
    sku: row.sku,
    barcode: row.barcode ?? '',
    category: row.category,
    subCategory: row.sub_category ?? '',
    brand: row.brand,
    quantity,
    unit: row.unit,
    reorderLevel: row.reorder_level,
    reorderQuantity: row.reorder_quantity,
    unitCost: num(row.unit_cost),
    sellingPrice: num(row.selling_price),
    taxRate: row.tax_rate,
    expiryDate: row.expiry_date ?? '',
    supplier: row.supplier ?? '',
    description: row.description ?? '',
    trackInventory: row.track_inventory,
    expiryApplicable: row.expiry_applicable,
    shelfLifeDays: row.shelf_life_days,
    batchTracking: row.batch_tracking,
    notes: row.notes ?? '',
    // T24: usage type, pack conversion and the dual-unit count. Two 500 ml
    // bottles (quantity 2 × content 500 ml) read as 1,000 ml — the bottle
    // and millilitre counts always agree because both derive from one row.
    usageType: row.usage_type || 'sell',
    contentQuantity,
    contentUnit: row.content_unit ?? null,
    contentTotal: contentQuantity == null ? null : Math.round(quantity * contentQuantity * 100) / 100,
    // T25: what is actually left — whole-unit stock minus partial service
    // consumption (2 × 500 ml − 20 ml used = 980 ml; after selling one
    // bottle: 1 × 500 − 20 = 480 ml). Derived from movements, cannot drift.
    contentRemaining: contentQuantity == null
      ? null
      : Math.round((quantity * contentQuantity - num(row.partial_consumed)) * 100) / 100,
    packSize,
    packs: Math.floor(quantity / packSize),
    looseUnits: quantity % packSize,
    // The existing frontend Product interface calls the photo `photo`.
    photo: row.image_url,
    draft: row.is_draft,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ''),
  };
}

function serializeMovement(row) {
  return {
    id: String(row.id),
    productId: String(row.product_id),
    productName: row.product_name,
    sku: row.sku,
    reason: row.reason,
    change: row.change_amount,
    // T24: corrections record before, after, reason and the worker.
    stockBefore: row.stock_before == null ? null : Number(row.stock_before),
    stockAfter: row.stock_after,
    worker: row.worker_name ?? null,
    date: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ''),
    type: row.type,
    referenceNo: row.reference_no,
  };
}

/** Column map shared by create + update. */
const COLUMN_BY_FIELD = {
  name: 'name',
  sku: 'sku',
  barcode: 'barcode',
  category: 'category',
  subCategory: 'sub_category',
  brand: 'brand',
  quantity: 'quantity',
  unit: 'unit',
  reorderLevel: 'reorder_level',
  reorderQuantity: 'reorder_quantity',
  unitCost: 'unit_cost',
  sellingPrice: 'selling_price',
  taxRate: 'tax_rate',
  expiryDate: 'expiry_date',
  supplier: 'supplier',
  description: 'description',
  trackInventory: 'track_inventory',
  expiryApplicable: 'expiry_applicable',
  shelfLifeDays: 'shelf_life_days',
  batchTracking: 'batch_tracking',
  notes: 'notes',
  isDraft: 'is_draft',
  usageType: 'usage_type',
  contentQuantity: 'content_quantity',
  contentUnit: 'content_unit',
  packSize: 'pack_size',
};

/** Fetch one product after a write. */
async function fetchProduct(salon, productId) {
  const { rows } = await query(
    `SELECT ${PRODUCT_COLUMNS} FROM inventory_products p
      WHERE p.salon_id = $1 AND p.id = $2`,
    [salon, productId],
  );
  return rows[0] ? serializeProduct(rows[0]) : null;
}

/** Record a stock movement (stock_before/after come from the live product
 *  row; the acting worker is recorded for the audit trail — T24). */
async function recordMovement({ salon, productId, change, reason, type = 'Adjustment', referenceNo = null, userId = null, stockBefore = null }) {
  if (!change) return null;
  const { rows } = await query(
    `WITH inserted AS (
       INSERT INTO inventory_movements
         (salon_id, product_id, change_amount, stock_before, stock_after, reason, type, reference_no, created_by)
       SELECT $1, $2, $3, $7, p.quantity, $4, $5, $6, $8
         FROM inventory_products p
        WHERE p.id = $2 AND p.salon_id = $1
       RETURNING id, product_id, change_amount, stock_before, stock_after, reason, type, reference_no, created_by, created_at
     )
     SELECT i.*, p.name AS product_name, p.sku, u.full_name AS worker_name
       FROM inserted i
       JOIN inventory_products p ON p.id = i.product_id
       LEFT JOIN users u ON u.id = i.created_by`,
    [salon, productId, change, reason, type, referenceNo, stockBefore, userId],
  );
  return rows[0] ? serializeMovement(rows[0]) : null;
}

function parseProductId(raw) {
  const productId = Number(raw);
  if (!Number.isInteger(productId) || productId <= 0) {
    throw new ApiError(400, 'Invalid product id.', { code: 'INVALID_PRODUCT_ID' });
  }
  return productId;
}

/** GET /api/v1/inventory/products
 *  T26 filters: ?lowStock=true (at/below reorder level) and
 *  ?expiringWithinDays=N (expiry-applicable products expiring within N days). */
async function list(req, res) {
  const conditions = ['p.salon_id = $1'];
  const params = [salonId(req)];

  if (req.query.lowStock === 'true') {
    conditions.push('p.reorder_level > 0 AND p.quantity <= p.reorder_level');
  }
  const expiring = Number(req.query.expiringWithinDays);
  if (Number.isInteger(expiring) && expiring >= 0) {
    params.push(expiring);
    conditions.push(
      `p.expiry_applicable AND p.expiry_date IS NOT NULL
       AND p.expiry_date <= CURRENT_DATE + ($${params.length})::integer`,
    );
  }

  const { rows } = await query(
    `SELECT ${PRODUCT_COLUMNS} FROM inventory_products p
      WHERE ${conditions.join(' AND ')}
      ORDER BY p.is_draft, p.created_at DESC, p.id DESC`,
    params,
  );
  res.json({ products: rows.map(serializeProduct) });
}

/** GET /api/v1/inventory/reorder-list — T26: what needs ordering now.
 *  Products at/below their reorder level, worst shortfalls first, with a
 *  suggested order quantity. Low-stock alerts clear automatically once a
 *  receipt/restock lifts quantity back above the level (derived, not stored). */
async function reorderList(req, res) {
  const { rows } = await query(
    `SELECT ${PRODUCT_COLUMNS} FROM inventory_products p
      WHERE p.salon_id = $1 AND p.reorder_level > 0 AND p.quantity <= p.reorder_level
      ORDER BY (p.reorder_level - p.quantity) DESC, p.name`,
    [salonId(req)],
  );
  res.json({
    products: rows.map((row) => {
      const product = serializeProduct(row);
      const lowBy = row.reorder_level - row.quantity;
      return {
        ...product,
        lowBy,
        suggestedOrder: row.reorder_quantity > 0 ? row.reorder_quantity : Math.max(1, lowBy),
      };
    }),
  });
}

/** GET /api/v1/inventory/movements — recent stock activity for details/report. */
async function movements(req, res) {
  const { rows } = await query(
    `SELECT m.id, m.product_id, p.name AS product_name, p.sku,
            m.change_amount, m.stock_before, m.stock_after, m.reason, m.type,
            m.reference_no, m.created_at, u.full_name AS worker_name
       FROM inventory_movements m
       JOIN inventory_products p ON p.id = m.product_id
       LEFT JOIN users u ON u.id = m.created_by
      WHERE m.salon_id = $1
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT 200`,
    [salonId(req)],
  );
  res.json({ movements: rows.map(serializeMovement) });
}

// POST /api/v1/inventory/products — multipart: all product fields + optional
// `image` (R2). Non-draft products with opening stock get an opening movement.
async function create(req, res) {
  const input = validateCreateProduct(req.body);
  const salon = salonId(req);

  let imageUrl = null;
  if (req.file) {
    imageUrl = await uploadImage({
      folder: 'inventory',
      salonId: salon,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
    });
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
  values.push(imageUrl);
  columns.push('image_url');
  placeholders.push(`$${values.length}`);

  let productId;
  try {
    const inserted = await query(
      `INSERT INTO inventory_products (${columns.join(', ')})
       VALUES (${placeholders.join(', ')})
       RETURNING id`,
      values,
    );
    productId = inserted.rows[0].id;
  } catch (err) {
    if (err.code === '23505') {
      const message = 'A product with this SKU already exists.';
      throw new ApiError(409, message, {
        code: 'SKU_IN_USE',
        fieldErrors: { sku: message },
      });
    }
    throw err;
  }

  const movement = !input.isDraft && input.quantity > 0
    ? await recordMovement({
        salon,
        productId,
        change: input.quantity,
        reason: 'Opening stock',
        type: 'Stock In',
        userId: req.user.id,
        stockBefore: 0,
      })
    : null;

  res.status(201).json({ product: await fetchProduct(salon, productId), movement });
}

// PATCH /api/v1/inventory/products/:id — partial edit. A new image replaces
// the old one in R2; `removeImage=true` clears it. Quantity changes are logged.
async function update(req, res) {
  const productId = parseProductId(req.params.id);
  const salon = salonId(req);
  const patch = validateUpdateProduct(req.body);

  const { rows: existingRows } = await query(
    'SELECT id, quantity, is_draft, image_url FROM inventory_products WHERE id = $1 AND salon_id = $2',
    [productId, salon],
  );
  const existing = existingRows[0];
  if (!existing) {
    throw new ApiError(404, 'Product not found.', { code: 'PRODUCT_NOT_FOUND' });
  }

  let newImageUrl;
  if (req.file) {
    newImageUrl = await uploadImage({
      folder: 'inventory',
      salonId: salon,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
    });
  }

  const sets = [];
  const values = [];
  for (const [field, column] of Object.entries(COLUMN_BY_FIELD)) {
    if (patch[field] !== undefined) {
      values.push(patch[field]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (newImageUrl) {
    values.push(newImageUrl);
    sets.push(`image_url = $${values.length}`);
  } else if (patch.removeImage && existing.image_url) {
    values.push(null);
    sets.push(`image_url = $${values.length}`);
  }

  if (sets.length) {
    values.push(productId, salon);
    try {
      await query(
        `UPDATE inventory_products SET ${sets.join(', ')}, updated_at = now()
          WHERE id = $${values.length - 1} AND salon_id = $${values.length}`,
        values,
      );
    } catch (err) {
      if (err.code === '23505') {
        const message = 'A product with this SKU already exists.';
        throw new ApiError(409, message, {
          code: 'SKU_IN_USE',
          fieldErrors: { sku: message },
        });
      }
      throw err;
    }
  }

  if (newImageUrl && existing.image_url) {
    await deleteImageByUrl(existing.image_url).catch(() => {});
  } else if (patch.removeImage && existing.image_url) {
    await deleteImageByUrl(existing.image_url).catch(() => {});
  }

  const delta = patch.quantity !== undefined && !patch.isDraft
    ? patch.quantity - existing.quantity
    : 0;
  const movement = delta
    ? await recordMovement({
        salon,
        productId,
        change: delta,
        reason: 'Product edit',
        type: delta > 0 ? 'Stock In' : 'Stock Out',
        userId: req.user.id,
        stockBefore: existing.quantity,
      })
    : null;

  res.json({ product: await fetchProduct(salon, productId), movement });
}

// POST /api/v1/inventory/products/:id/adjust — atomic stock adjustment.
// Body: { change: ±integer, reason: string, type?: movement type }.
async function adjust(req, res) {
  const productId = parseProductId(req.params.id);
  const salon = salonId(req);
  const input = validateAdjustment(req.body);
  const client = await pool.connect();
  let movement = null;

  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT id, name, sku, quantity, is_draft FROM inventory_products WHERE id = $1 AND salon_id = $2 FOR UPDATE',
      [productId, salon],
    );
    const product = rows[0];
    if (!product) {
      throw new ApiError(404, 'Product not found.', { code: 'PRODUCT_NOT_FOUND' });
    }
    const nextQuantity = product.quantity + input.change;
    if (nextQuantity < 0) {
      throw new ApiError(400, 'Adjustment exceeds the available stock.', {
        code: 'INSUFFICIENT_STOCK',
        fieldErrors: { quantity: 'Adjustment exceeds the available stock.' },
      });
    }
    await client.query(
      'UPDATE inventory_products SET quantity = $1, is_draft = false, updated_at = now() WHERE id = $2 AND salon_id = $3',
      [nextQuantity, productId, salon],
    );
    const moved = await client.query(
      `INSERT INTO inventory_movements
         (salon_id, product_id, change_amount, stock_before, stock_after, reason, type, created_by)
       VALUES ($1, $2, $3, $7, $4, $5, $6, $8)
       RETURNING id, product_id, change_amount, stock_before, stock_after, reason, type, reference_no, created_by, created_at`,
      [salon, productId, input.change, nextQuantity, input.reason, input.type,
        product.quantity, req.user.id],
    );
    movement = serializeMovement({
      ...moved.rows[0],
      product_name: product.name,
      sku: product.sku,
      worker_name: req.user.full_name ?? null,
    });
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  res.json({ product: await fetchProduct(salon, productId), movement });
}

// POST /api/v1/inventory/products/:id/count — T24 quick stock count.
// Body: { counted: integer ≥ 0, reason: string }. The correction records
// before, after, reason and the counting worker on the movement trail; a
// count equal to the current stock changes nothing (still 200).
async function count(req, res) {
  const productId = parseProductId(req.params.id);
  const salon = salonId(req);
  const input = validateCount(req.body);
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

    if (product.quantity === input.counted) {
      await client.query('COMMIT');
      return res.json({
        product: await fetchProduct(salon, productId),
        movement: null,
        message: 'Count matches the current stock — nothing to correct.',
      });
    }

    await client.query(
      'UPDATE inventory_products SET quantity = $1, is_draft = false, updated_at = now() WHERE id = $2 AND salon_id = $3',
      [input.counted, productId, salon],
    );
    const moved = await client.query(
      `INSERT INTO inventory_movements
         (salon_id, product_id, change_amount, stock_before, stock_after, reason, type, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, 'Adjustment', $7)
       RETURNING id, product_id, change_amount, stock_before, stock_after, reason, type, reference_no, created_by, created_at`,
      [salon, productId, input.counted - product.quantity, product.quantity,
        input.counted, input.reason, req.user.id],
    );
    const movement = serializeMovement({
      ...moved.rows[0],
      product_name: product.name,
      sku: product.sku,
      worker_name: req.user.full_name ?? null,
    });
    await client.query('COMMIT');
    res.json({ product: await fetchProduct(salon, productId), movement });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------------------
// T25 — service stock recipes: which product, how much per service.
// Consumed when an appointment with the service is COMPLETED (exactly once,
// guarded by movement references). Cancelled/no-show consumes zero.
// ---------------------------------------------------------------------------

/** GET /api/v1/inventory/recipes?serviceId= — list recipes (all, or one service). */
async function listRecipes(req, res) {
  const salon = salonId(req);
  const serviceIdRaw = req.query.serviceId;
  let sql = `SELECT r.id, r.service_id, r.product_id, r.amount, r.notes,
                    s.name AS service_name, p.name AS product_name, p.sku,
                    p.content_quantity, p.content_unit
               FROM service_recipes r
               JOIN services s ON s.id = r.service_id
               JOIN inventory_products p ON p.id = r.product_id
              WHERE r.salon_id = $1`;
  const params = [salon];
  if (serviceIdRaw !== undefined && serviceIdRaw !== '') {
    const serviceId = Number(serviceIdRaw);
    if (!Number.isInteger(serviceId) || serviceId <= 0) {
      throw new ApiError(400, 'Invalid service id.', { code: 'INVALID_SERVICE_ID' });
    }
    params.push(serviceId);
    sql += ` AND r.service_id = $${params.length}`;
  }
  sql += ' ORDER BY s.name, p.name';

  const { rows } = await query(sql, params);
  res.json({
    recipes: rows.map((row) => ({
      id: String(row.id),
      serviceId: String(row.service_id),
      serviceName: row.service_name,
      productId: String(row.product_id),
      productName: row.product_name,
      sku: row.sku,
      amount: num(row.amount),
      // Amount meaning: content unit when the product has a content size.
      unit: row.content_unit ? String(row.content_unit) : 'unit',
      notes: row.notes ?? '',
    })),
  });
}

/** POST /api/v1/inventory/recipes — { serviceId, productId, amount, notes? }. */
async function createRecipe(req, res) {
  const input = validateRecipe(req.body);
  const salon = salonId(req);

  const { rows: serviceRows } = await query(
    'SELECT id FROM services WHERE id = $1 AND salon_id = $2',
    [input.serviceId, salon],
  );
  if (!serviceRows[0]) {
    throw new ApiError(404, 'Service not found.', { code: 'SERVICE_NOT_FOUND' });
  }
  const { rows: productRows } = await query(
    'SELECT id, content_quantity FROM inventory_products WHERE id = $1 AND salon_id = $2',
    [input.productId, salon],
  );
  if (!productRows[0]) {
    throw new ApiError(404, 'Product not found.', { code: 'PRODUCT_NOT_FOUND' });
  }
  // Whole-unit products need whole-unit amounts.
  if (productRows[0].content_quantity == null && !Number.isInteger(input.amount)) {
    throw new ApiError(400, 'Validation failed', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { amount: 'This product is counted in whole units — enter a whole number.' },
    });
  }

  try {
    const { rows } = await query(
      `INSERT INTO service_recipes (salon_id, service_id, product_id, amount, notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [salon, input.serviceId, input.productId, input.amount, input.notes],
    );
    res.status(201).json({ recipeId: String(rows[0].id) });
  } catch (err) {
    if (err.code === '23505') {
      throw new ApiError(409, 'This service already uses that product.', {
        code: 'RECIPE_EXISTS',
      });
    }
    throw err;
  }
}

/** DELETE /api/v1/inventory/recipes/:id */
async function removeRecipe(req, res) {
  const recipeId = Number(req.params.id);
  if (!Number.isInteger(recipeId) || recipeId <= 0) {
    throw new ApiError(400, 'Invalid recipe id.', { code: 'INVALID_RECIPE_ID' });
  }
  const { rowCount } = await query(
    'DELETE FROM service_recipes WHERE id = $1 AND salon_id = $2',
    [recipeId, salonId(req)],
  );
  if (!rowCount) {
    throw new ApiError(404, 'Recipe not found.', { code: 'RECIPE_NOT_FOUND' });
  }
  res.json({ message: 'Recipe removed.' });
}

/** DELETE /api/v1/inventory/products/:id */
async function remove(req, res) {
  const productId = parseProductId(req.params.id);
  const salon = salonId(req);
  const { rows: existing } = await query(
    'SELECT image_url FROM inventory_products WHERE id = $1 AND salon_id = $2',
    [productId, salon],
  );
  if (!existing[0]) {
    throw new ApiError(404, 'Product not found.', { code: 'PRODUCT_NOT_FOUND' });
  }
  await query('DELETE FROM inventory_products WHERE id = $1 AND salon_id = $2', [productId, salon]);
  if (existing[0].image_url) await deleteImageByUrl(existing[0].image_url).catch(() => {});
  res.json({ message: 'Product deleted.' });
}

module.exports = {
  list, movements, create, update, adjust, count, remove, reorderList,
  listRecipes, createRecipe, removeRecipe,
};