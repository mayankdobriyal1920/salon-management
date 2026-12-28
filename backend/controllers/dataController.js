// T31 — Move existing salon data safely: CSV import/export for services,
// customers, and inventory products.
//
// Import flow:
//   POST /api/v1/data/import/preview — parse CSV, validate rows, return
//                                       preview with valid/invalid/duplicate
//                                       rows. Does NOT modify data.
//   POST /api/v1/data/import/confirm   — apply a previously previewed import.
//                                         Idempotent: re-importing does not
//                                         create duplicates.
//   GET  /api/v1/data/sample?type=…    — download a sample CSV template.
//
// Export flow:
//   GET /api/v1/data/export?type=…    — download current data as CSV.
//
// CSV parsing uses csv-parse (handles quoted fields, embedded commas,
// leading zeros, etc.). CSV generation is manual string building.

const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const { parse } = require('csv-parse/sync');

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);
const round2 = (value) => Math.round(value * 100) / 100;

const TYPE_COLUMNS = {
  services: [
    'name', 'price', 'duration_minutes', 'description', 'category',
    'is_active', 'image_url',
  ],
  customers: [
    'name', 'phone', 'email', 'gender', 'dob', 'notes',
  ],
  inventory: [
    'name', 'sku', 'barcode', 'category', 'sub_category', 'brand',
    'quantity', 'unit', 'reorder_level', 'reorder_quantity',
    'unit_cost', 'selling_price', 'tax_rate', 'expiry_date', 'supplier',
    'description', 'track_inventory', 'expiry_applicable',
    'shelf_life_days', 'batch_tracking', 'notes', 'image_url', 'is_draft',
  ],
};

const BOOLEAN_FIELDS = {
  services: ['is_active'],
  customers: [],
  inventory: ['track_inventory', 'expiry_applicable', 'shelf_life_days', 'batch_tracking', 'image_url', 'is_draft'],
};

// CSV escaping: wrap in quotes if contains comma, quote, or newline;
// double any internal quotes.
function csvCell(value) {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function csvHeader(headers) {
  return headers.map(csvCell).join(',');
}

function csvRow(values) {
  return values.map(csvCell).join(',');
}

/** Parse a CSV string into an array of row objects using the header row. */
function parseCsv(csvText) {
  const records = parse(csvText, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  });
  return records;
}

/** Build a sample CSV for a given type. */
function sampleCsv(type) {
  const columns = TYPE_COLUMNS[type];
  if (!columns) {
    throw new ApiError(400, 'Invalid type.', { code: 'INVALID_TYPE' });
  }

  const sampleRows = {
    services: [
      { name: 'Hair Cut', price: '300.00', duration_minutes: '30', description: "Gentlemen's haircut", category: 'Haircut', is_active: 'true', image_url: '' },
      { name: 'Beard Trim', price: '150.00', duration_minutes: '20', description: 'Beard shaping and trim', category: 'Grooming', is_active: 'true', image_url: '' },
      { name: 'Hair Coloring', price: '2500.00', duration_minutes: '120', description: 'Full hair coloring with highlights', category: 'Color', is_active: 'true', image_url: '' },
    ],
    customers: [
      { name: 'Ramesh Kumar', phone: '9876543210', email: 'ramesh@example.com', gender: 'Male', dob: '1985-05-15', notes: 'Prefers morning appointments' },
      { name: 'Priya Sharma', phone: '9876543211', email: 'priya.sharma@example.com', gender: 'Female', dob: '1990-08-22', notes: 'Likes organic products' },
      { name: 'अमित कुमार', phone: '9876543212', email: 'amit.k@example.com', gender: 'Male', dob: '1982-11-10', notes: 'Weekend appointments only' },
    ],
    inventory: [
      { name: 'Shampoo 500ml', sku: 'SHM-500-001', barcode: '8901234567890', category: 'Hair Care', sub_category: '', brand: 'FixtureBrand', quantity: '10', unit: 'Bottle', reorder_level: '5', reorder_quantity: '20', unit_cost: '150.00', selling_price: '250.00', tax_rate: '18% GST', expiry_date: '2027-12-31', supplier: 'Fixture Supplier', description: 'Gentle daily use shampoo', track_inventory: 'true', expiry_applicable: 'true', shelf_life_days: '730', batch_tracking: 'false', notes: 'Fast moving item', image_url: '', is_draft: 'false' },
      { name: 'Hair Color Dye', sku: 'CLR-100-002', barcode: '8901234567891', category: 'Color', sub_category: '', brand: 'ColorPro', quantity: '5', unit: 'Tube', reorder_level: '3', reorder_quantity: '10', unit_cost: '400.00', selling_price: '600.00', tax_rate: '18% GST', expiry_date: '2026-06-30', supplier: 'ColorPro Distributors', description: 'Ammonia-free hair color', track_inventory: 'true', expiry_applicable: 'true', shelf_life_days: '365', batch_tracking: 'true', notes: 'Keep refrigerated', image_url: '', is_draft: 'false' },
    ],
  };

  return [csvHeader(columns), ...sampleRows[type].map(row => csvRow(columns.map(c => row[c] ?? '')))].join('\n');
}

/** Validate a single row for a given type. Returns { valid, errors, normalized }. */
function validateRow(type, row, existingKeys) {
  const errors = [];
  const normalized = {};

  const cols = TYPE_COLUMNS[type];

  for (const col of cols) {
    let value = row[col] !== undefined ? String(row[col]).trim() : '';
    normalized[col] = value;
  }

  // Type-specific validation
  if (type === 'services') {
    if (!normalized.name) errors.push('Name is required.');
    else if (normalized.name.length > 120) errors.push('Name must be 120 characters or fewer.');

    const price = Number(normalized.price);
    if (!Number.isFinite(price) || price < 0) errors.push('Price must be a valid number >= 0.');

    const d = parseInt(normalized.duration_minutes, 10);
    if (!Number.isInteger(d) || d < 1 || d > 1440) errors.push('Duration minutes must be between 1 and 1440.');
    else normalized.duration_minutes = d;

    if (!normalized.is_active) normalized.is_active = 'true';
    else if (['true', 'false'].includes(normalized.is_active.toLowerCase())) {
      normalized.is_active = normalized.is_active.toLowerCase() === 'true' ? 'true' : 'false';
    } else {
      normalized.is_active = 'true';
    }

    if (!normalized.category) normalized.category = '';
  } else if (type === 'customers') {
    if (!normalized.name) errors.push('Name is required.');
    else if (normalized.name.length > 120) errors.push('Name must be 120 characters or fewer.');

    if (!normalized.phone) errors.push('Phone is required.');
    else if (normalized.phone.length < 4 || normalized.phone.length > 20) {
      errors.push('Phone must be 4-20 characters.');
    }

    if (normalized.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized.email)) {
      errors.push('Email must be a valid email address.');
    }
  } else if (type === 'inventory') {
    if (!normalized.name) errors.push('Name is required.');
    else if (normalized.name.length > 120) errors.push('Name must be 120 characters or fewer.');

    if (!normalized.sku) errors.push('SKU is required.');
    else if (normalized.sku.length > 40) errors.push('SKU must be 40 characters or fewer.');

    if (!normalized.quantity) normalized.quantity = '0';
    const q = Number(normalized.quantity);
    if (!Number.isInteger(q) || q < 0) errors.push('Quantity must be a whole number >= 0.');
    else normalized.quantity = q;

    const price = Number(normalized.price);
    if (!Number.isFinite(price) || price < 0) errors.push('Price must be a valid number >= 0.');

    const sellingPrice = Number(normalized.selling_price);
    if (!Number.isFinite(sellingPrice) || sellingPrice < 0) errors.push('Selling price must be a valid number >= 0.');
    else normalized.sellingPrice = round2(sellingPrice);

    const costPrice = Number(normalized.unit_cost);
    if (!Number.isFinite(costPrice) || costPrice < 0) errors.push('Unit cost must be a valid number >= 0.');
    else normalized.unit_cost = round2(costPrice);

    if (!normalized.reorder_level) normalized.reorder_level = '0';
    const rl = Number(normalized.reorder_level);
    if (isNaN(rl) || rl < 0) errors.push('Reorder level must be a whole number >= 0.');
    else normalized.reorder_level = rl;

    if (!normalized.reorder_quantity) normalized.reorder_quantity = '0';
    const rq = Number(normalized.reorder_quantity);
    if (isNaN(rq) || rq < 0) errors.push('Reorder quantity must be a whole number >= 0.');
    else normalized.reorder_quantity = rq;

    if (!normalized.shelf_life_days) normalized.shelf_life_days = '0';
    const sl = Number(normalized.shelf_life_days);
    if (isNaN(sl) || sl < 0) errors.push('Shelf life days must be a whole number >= 0.');
    else normalized.shelf_life_days = sl;

    for (const field of ['track_inventory', 'expiry_applicable', 'is_draft']) {
      if (!normalized[field]) normalized[field] = 'false';
      else if (['true', 'false'].includes(normalized[field].toLowerCase())) {
        normalized[field] = normalized[field].toLowerCase() === 'true' ? 'true' : 'false';
      } else {
        normalized[field] = 'false';
      }
    }

    if (!normalized.batch_tracking) normalized.batch_tracking = 'false';
    else if (['true', 'false'].includes(normalized.batch_tracking.toLowerCase())) {
      normalized.batch_tracking = normalized.batch_tracking.toLowerCase() === 'true' ? 'true' : 'false';
    } else {
      normalized.batch_tracking = 'false';
    }

    if (!normalized.image_url) normalized.image_url = '';
  }

  return { valid: errors.length === 0, errors, normalized };
}

/** Build existing key sets for duplicate detection. */
async function buildExistingKeys(salon, type) {
  const existing = { services: new Set(), customers: new Set(), inventory: new Set() };

  if (type === 'services') {
    const { rows } = await query('SELECT lower(name) AS k FROM services WHERE salon_id = $1', [salon]);
    for (const r of rows) existing.services.add(r.k);
  } else if (type === 'customers') {
    const { rows } = await query('SELECT phone FROM app_users WHERE salon_id = $1', [salon]);
    for (const r of rows) existing.customers.add(r.phone);
  } else if (type === 'inventory') {
    const { rows } = await query('SELECT lower(sku) AS k FROM inventory_products WHERE salon_id = $1', [salon]);
    for (const r of rows) existing.inventory.add(r.k);
  }

  return existing;
}

/** GET /api/v1/data/sample?type=… — sample CSV template. */
async function getSampleCsv(req, res) {
  const type = req.query.type;
  if (!TYPE_COLUMNS[type]) {
    throw new ApiError(400, 'Invalid type. Use services, customers, or inventory.', {
      code: 'INVALID_TYPE',
    });
  }

  const csv = sampleCsv(type);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="sample_${type}.csv"`);
  res.send(csv);
}

/** POST /api/v1/data/import/preview — parse CSV, validate rows, return preview. */
async function previewImport(req, res) {
  const salon = salonId(req);
  const type = req.body.type;
  if (!TYPE_COLUMNS[type]) {
    throw new ApiError(400, 'Invalid type. Use services, customers, or inventory.', {
      code: 'INVALID_TYPE',
    });
  }

  const csvText = req.file.buffer.toString('utf-8');
  let records;
  try {
    records = parseCsv(csvText);
  } catch (err) {
    throw new ApiError(400, `Failed to parse CSV: ${err.message}`, {
      code: 'INVALID_CSV',
    });
  }

  if (records.length === 0) {
    throw new ApiError(400, 'CSV file is empty or has no data rows.', {
      code: 'EMPTY_CSV',
    });
  }

  const existing = await buildExistingKeys(salon, type);

  const validRows = [];
  const invalidRows = [];
  const duplicateRows = [];

  for (let i = 0; i < records.length; i++) {
    const rowNum = i + 2;
    const { valid, errors, normalized } = validateRow(type, records[i], existing);

    const rowEntry = {
      row: rowNum,
      ...records[i],
    };

    if (!valid) {
      invalidRows.push({ ...rowEntry, errors });
    } else if (
      (type === 'services' && existing.services.has(normalized.name.toLowerCase())) ||
      (type === 'customers' && existing.customers.has(normalized.phone)) ||
      (type === 'inventory' && existing.inventory.has(normalized.sku.toLowerCase()))
    ) {
      duplicateRows.push({ ...rowEntry, error: 'Duplicate - already exists' });
    } else {
      validRows.push({ ...rowEntry, ...normalized });
      if (type === 'services' && normalized.name) existing.services.add(normalized.name.toLowerCase());
      if (type === 'customers' && normalized.phone) existing.customers.add(normalized.phone);
      if (type === 'inventory' && normalized.sku) existing.inventory.add(normalized.sku.toLowerCase());
    }
  }

  const { rows: importRows } = await query(
    `INSERT INTO data_imports (salon_id, type, status, row_count, import_data)
     VALUES ($1, $2, 'pending', $3, $4)
     RETURNING id`,
    [salon, type, validRows.length, JSON.stringify(validRows)]
  );

  res.json({
    importId: importRows[0].id,
    type,
    totalRows: records.length,
    validCount: validRows.length,
    invalidCount: invalidRows.length,
    duplicateCount: duplicateRows.length,
    validRows,
    invalidRows,
    duplicateRows,
    errors: invalidRows.map(r => r.errors),
  });
}

/** POST /api/v1/data/import/confirm — apply a previewed import. */
async function confirmImport(req, res) {
  const { importId } = req.body;
  const salon = salonId(req);

  const { rows: importRows } = await query(
    `SELECT * FROM data_imports WHERE id = $1 AND salon_id = $2 AND status = $3`,
    [importId, salon, 'pending'],
  );
  if (!importRows[0]) {
    throw new ApiError(404, 'Import not found or already processed.', {
      code: 'IMPORT_NOT_FOUND',
    });
  }

  const importRow = importRows[0];
  const validRows = importRow.import_data || [];
  const type = importRow.type;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let successCount = 0;

    for (const row of validRows) {
      if (type === 'services') {
        await client.query(
          `INSERT INTO services (salon_id, name, price, duration_minutes, description, category_prices, is_active, image_url)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (salon_id, lower(name)) DO UPDATE SET
             price = EXCLUDED.price,
             duration_minutes = EXCLUDED.duration_minutes,
             description = EXCLUDED.description,
             category_prices = EXCLUDED.category_prices,
             is_active = EXCLUDED.is_active,
             image_url = EXCLUDED.image_url,
             updated_at = now()`,
          [salon, row.name, row.price, row.duration_minutes, row.description, '{}', row.is_active, row.image_url]
        );
      } else if (type === 'customers') {
        await client.query(
          `INSERT INTO app_users (salon_id, name, phone, email, gender, dob, notes)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (salon_id, phone) DO UPDATE SET
             name = EXCLUDED.name,
             email = EXCLUDED.email,
             gender = EXCLUDED.gender,
             dob = EXCLUDED.dob,
             notes = EXCLUDED.notes,
             updated_at = now()`,
          [salon, row.name, row.phone, row.email, row.gender, row.dob, row.notes]
        );
      } else if (type === 'inventory') {
        await client.query(
          `INSERT INTO inventory_products
           (salon_id, name, sku, barcode, category, sub_category, brand, quantity, unit,
            reorder_level, reorder_quantity, unit_cost, selling_price, tax_rate,
            expiry_date, supplier, description, track_inventory, expiry_applicable,
            shelf_life_days, batch_tracking, notes, is_draft)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
           ON CONFLICT (salon_id, lower(sku)) DO UPDATE SET
             name = EXCLUDED.name,
             barcode = EXCLUDED.barcode,
             category = EXCLUDED.category,
             sub_category = EXCLUDED.sub_category,
             brand = EXCLUDED.brand,
             quantity = EXCLUDED.quantity,
             unit = EXCLUDED.unit,
             reorder_level = EXCLUDED.reorder_level,
             reorder_quantity = EXCLUDED.reorder_quantity,
             unit_cost = EXCLUDED.unit_cost,
             selling_price = EXCLUDED.selling_price,
             tax_rate = EXCLUDED.tax_rate,
             expiry_date = EXCLUDED.expiry_date,
             supplier = EXCLUDED.supplier,
             description = EXCLUDED.description,
             track_inventory = EXCLUDED.track_inventory,
             expiry_applicable = EXCLUDED.expiry_applicable,
             shelf_life_days = EXCLUDED.shelf_life_days,
             batch_tracking = EXCLUDED.batch_tracking,
             notes = EXCLUDED.notes,
             is_draft = EXCLUDED.is_draft,
             updated_at = now()`,
          [salon, row.name, row.sku, row.barcode, row.category, row.sub_category, row.brand,
           row.quantity, row.unit, row.reorder_level, row.reorder_quantity,
           row.unit_cost, row.selling_price, row.tax_rate, row.expiry_date,
           row.supplier, row.description, row.track_inventory, row.expiry_applicable,
           row.shelf_life_days, row.batch_tracking, row.notes, row.is_draft]
        );
      }
      successCount++;
    }

    await client.query(
      `UPDATE data_imports
       SET status = 'completed', success_count = $1, error_count = $2, completed_at = now()
       WHERE id = $3`,
      [successCount, 0, importId]
    );

    await client.query('COMMIT');

    res.json({
      importId,
      type,
      successCount,
      errorCount: 0,
      message: `Successfully imported ${successCount} ${type}.`,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    await client.query(
      `UPDATE data_imports
       SET status = 'failed', error_count = $1, completed_at = now()
       WHERE id = $2`,
      [1, importId]
    );
    throw err;
  } finally {
    client.release();
  }
}

/** GET /api/v1/data/export?type=… — export data as CSV. */
async function exportData(req, res) {
  const salon = salonId(req);
  const type = req.query.type;
  if (!TYPE_COLUMNS[type]) {
    throw new ApiError(400, 'Invalid type. Use services, customers, or inventory.', {
      code: 'INVALID_TYPE',
    });
  }

  const columns = TYPE_COLUMNS[type];
  let sql, params;

  if (type === 'services') {
    sql = `SELECT name, price, duration_minutes, description, category_prices,
                  is_active, image_url
           FROM services WHERE salon_id = $1 ORDER BY name`;
    params = [salon];
  } else if (type === 'customers') {
    sql = `SELECT name, phone, email, gender, dob, notes
           FROM app_users WHERE salon_id = $1 ORDER BY name`;
    params = [salon];
  } else if (type === 'inventory') {
    sql = `SELECT name, sku, barcode, category, sub_category, brand, quantity, unit,
                  reorder_level, reorder_quantity, unit_cost, selling_price, tax_rate,
                  expiry_date, supplier, description, track_inventory, expiry_applicable,
                  shelf_life_days, batch_tracking, notes, is_draft
           FROM inventory_products WHERE salon_id = $1 ORDER BY name`;
    params = [salon];
  }

  const { rows } = await query(sql, params);

  const lines = [csvHeader(columns)];
  for (const row of rows) {
    lines.push(csvRow(columns.map(c => row[c] ?? '')));
  }

  const csv = lines.join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${type}_export_${new Date().toISOString().slice(0,10)}.csv"`);
  res.send(csv);
}

module.exports = { getSampleCsv, previewImport, confirmImport, exportData };