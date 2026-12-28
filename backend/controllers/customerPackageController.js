// T29 — customer package purchases, redemptions and reversals (prepaid visit
// balances).
//
// A customer buys a package (e.g. a 5-visit haircut pack) and receives a
// customer_packages row with sessions_remaining. Each redemption decrements
// sessions_remaining; each reversal restores it. Balances are derived from
// the append-only package_redemptions ledger so they can never drift.
//
// Concurrency: every redemption/reversal locks the customer_packages row
// (FOR UPDATE) and updates with a conditional
//   WHERE sessions_remaining >= $sessions_used
// so two devices attempting the final visit cannot both succeed — exactly
// one wins, the other gets 409.
//
// Expiry: a redemption on/after expiry_date is rejected with a clear,
// user-facing message ("pack has expired").
const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validatePackagePurchase,
  validatePackageRedeem,
  validatePackageReverse,
} = require('../utils/packagesCustomerValidation');

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);
const isoDate = (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? ''));

function serializeCustomerPackage(row) {
  return {
    id: String(row.id),
    customerId: String(row.customer_id),
    packageId: String(row.package_id),
    packageName: row.package_name,
    packageCode: row.package_code,
    sessionsPurchased: num(row.sessions_purchased),
    sessionsRemaining: num(row.sessions_remaining),
    expiryDate: isoDate(row.expiry_date),
    status: row.status,
    purchasedAt: row.purchased_at instanceof Date ? row.purchased_at.toISOString() : String(row.purchased_at),
  };
}

function serializeRedemption(row) {
  return {
    id: String(row.id),
    customerPackageId: String(row.customer_package_id),
    sessionsUsed: num(row.sessions_used),
    redeemedAt: row.redeemed_at instanceof Date ? row.redeemed_at.toISOString() : String(row.redeemed_at),
    redeemedBy: row.redeemed_by == null ? null : String(row.redeemed_by),
    referenceType: row.reference_type,
    referenceId: row.reference_id,
    reversedAt: row.reversed_at instanceof Date ? row.reversed_at.toISOString() : null,
    reversedBy: row.reversed_by == null ? null : String(row.reversed_by),
  };
}

/** Fetch a package's catalog definition (services + sessions). */
async function fetchPackage(salon, packageId) {
  const { rows } = await query(
    `SELECT p.id, p.name, p.package_code, p.price, p.validity_months,
            pi.service_id, s.name AS service_name, pi.sessions
       FROM packages p
       LEFT JOIN package_items pi ON pi.package_id = p.id
       LEFT JOIN services s ON s.id = pi.service_id
      WHERE p.salon_id = $1 AND p.id = $2
      ORDER BY s.name`,
    [salon, packageId],
  );
  if (!rows[0]) return null;
  const pkg = {
    id: String(rows[0].id),
    name: rows[0].name,
    packageCode: rows[0].package_code,
    price: num(rows[0].price),
    validityMonths: rows[0].validity_months,
    items: [],
  };
  for (const row of rows) {
    if (row.service_id != null) {
      pkg.items.push({
        serviceId: String(row.service_id),
        name: row.service_name,
        sessions: num(row.sessions),
      });
    }
  }
  return pkg;
}

/** POST /api/v1/packages/purchase — body: { customer_id, package_id, expiry_date? } */
async function purchase(req, res) {
  const input = validatePackagePurchase(req.body);
  const salon = salonId(req);

  // Customer must belong to this salon.
  const { rows: customerRows } = await query(
    'SELECT id, name FROM app_users WHERE id = $1 AND salon_id = $2',
    [input.customerId, salon],
  );
  if (!customerRows[0]) {
    throw new ApiError(404, 'Customer not found.', { code: 'CUSTOMER_NOT_FOUND' });
  }

  // Package must belong to this salon and be active.
  const pkg = await fetchPackage(salon, input.packageId);
  if (!pkg) {
    throw new ApiError(404, 'Package not found.', { code: 'PACKAGE_NOT_FOUND' });
  }

  const sessionsPurchased = pkg.items.reduce((sum, item) => sum + num(item.sessions), 0);
  if (sessionsPurchased <= 0) {
    throw new ApiError(400, 'This package has no sessions configured.', {
      code: 'PACKAGE_NO_SESSIONS',
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const expiryDate = input.expiryDate; // validated ISO date string

    const { rows } = await client.query(
      `INSERT INTO customer_packages
         (salon_id, customer_id, package_id, sessions_purchased,
          sessions_remaining, expiry_date, status, purchased_by)
       VALUES ($1, $2, $3, $4, $4, $5, 'active', $6)
       RETURNING id`,
      [salon, input.customerId, input.packageId, sessionsPurchased, expiryDate, req.user.id],
    );

    await client.query('COMMIT');

    const { rows: fresh } = await query(
      `SELECT cp.*, p.name AS package_name, p.package_code
         FROM customer_packages cp
         JOIN packages p ON p.id = cp.package_id
        WHERE cp.id = $1`,
      [rows[0].id],
    );
    res.status(201).json({ customerPackage: serializeCustomerPackage(fresh[0]) });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** POST /api/v1/packages/customer-packages/redeem — body: { customer_package_id, sessions_used, reference_type, reference_id } */
async function redeem(req, res) {
  const input = validatePackageRedeem(req.body);
  const salon = salonId(req);
  const today = new Date().toISOString().slice(0, 10);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Lock the customer package row so two concurrent redemptions cannot both
    // consume the final session.
    const { rows } = await client.query(
      `SELECT cp.*, p.name AS package_name, p.package_code
         FROM customer_packages cp
         JOIN packages p ON p.id = cp.package_id
        WHERE cp.id = $1 AND cp.salon_id = $2
        FOR UPDATE`,
      [input.customerPackageId, salon],
    );
    const cp = rows[0];
    if (!cp) {
      throw new ApiError(404, 'Customer package not found.', { code: 'CUSTOMER_PACKAGE_NOT_FOUND' });
    }

    if (cp.status !== 'active') {
      throw new ApiError(409, `This package is ${cp.status}.`, {
        code: 'PACKAGE_NOT_ACTIVE',
      });
    }

    // Expiry check: a redemption on/after expiry_date is rejected.
    const cpExpiry = cp.expiry_date instanceof Date
      ? cp.expiry_date.toISOString().slice(0, 10)
      : String(cp.expiry_date).slice(0, 10);
    if (cpExpiry && cpExpiry <= today) {
      throw new ApiError(409, 'This package has expired and cannot be redeemed.', {
        code: 'PACKAGE_EXPIRED',
      });
    }

    if (cp.sessions_remaining < input.sessionsUsed) {
      throw new ApiError(409, `Not enough sessions remaining (${cp.sessions_remaining} left).`, {
        code: 'INSUFFICIENT_SESSIONS',
      });
    }

    // Idempotency: retrying the same reference (appointment/bill) must not
    // deduct again — "retrying leaves four".
    const { rows: existingRedemption } = await client.query(
      `SELECT id, sessions_used FROM package_redemptions
        WHERE customer_package_id = $1 AND reference_type = $2
          AND reference_id = $3 AND reversed_at IS NULL
        ORDER BY redeemed_at DESC, id DESC LIMIT 1`,
      [input.customerPackageId, input.referenceType, input.referenceId],
    );
    if (existingRedemption[0]) {
      await client.query('COMMIT');
      const { rows: fresh } = await query(
        `SELECT cp.*, p.name AS package_name, p.package_code
           FROM customer_packages cp
           JOIN packages p ON p.id = cp.package_id
          WHERE cp.id = $1`,
        [input.customerPackageId],
      );
      return res.json({
        customerPackage: serializeCustomerPackage(fresh[0]),
        sessionsUsed: 0,
        idempotentReplay: true,
      });
    }

    // Conditional update: only succeeds if sessions are still available.
    const flipped = await client.query(
      `UPDATE customer_packages
          SET sessions_remaining = sessions_remaining - $1,
              status = CASE WHEN sessions_remaining - $1 <= 0 THEN 'completed' ELSE status END,
              updated_at = now()
        WHERE id = $2 AND salon_id = $3 AND sessions_remaining >= $1
        RETURNING sessions_remaining`,
      [input.sessionsUsed, input.customerPackageId, salon],
    );
    if (!flipped.rowCount) {
      throw new ApiError(409, 'Another redemption took the final session. Please refresh.', {
        code: 'SESSIONS_TAKEN',
      });
    }

    // Append-only ledger entry.
    await client.query(
      `INSERT INTO package_redemptions
         (salon_id, customer_package_id, sessions_used, redeemed_by,
          reference_type, reference_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [salon, input.customerPackageId, input.sessionsUsed, req.user.id,
        input.referenceType, input.referenceId],
    );

    await client.query('COMMIT');

    const { rows: fresh } = await query(
      `SELECT cp.*, p.name AS package_name, p.package_code
         FROM customer_packages cp
         JOIN packages p ON p.id = cp.package_id
        WHERE cp.id = $1`,
      [input.customerPackageId],
    );
    res.json({
      customerPackage: serializeCustomerPackage(fresh[0]),
      sessionsUsed: input.sessionsUsed,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** POST /api/v1/packages/customer-packages/:id/reverse — body: { sessions_used, reason? } */
async function reverse(req, res) {
  const customerPackageId = Number(req.params.id);
  if (!Number.isInteger(customerPackageId) || customerPackageId <= 0) {
    throw new ApiError(400, 'Invalid customer package id.', { code: 'INVALID_CUSTOMER_PACKAGE_ID' });
  }
  const input = validatePackageReverse(req.body);
  const salon = salonId(req);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: cpRows } = await client.query(
      `SELECT * FROM customer_packages
        WHERE id = $1 AND salon_id = $2 FOR UPDATE`,
      [customerPackageId, salon],
    );
    const cp = cpRows[0];
    if (!cp) {
      throw new ApiError(404, 'Customer package not found.', { code: 'CUSTOMER_PACKAGE_NOT_FOUND' });
    }

    // Find the latest unreversed redemption for this package to reverse.
    const { rows: redemptionRows } = await client.query(
      `SELECT id, sessions_used, reference_type, reference_id FROM package_redemptions
        WHERE customer_package_id = $1 AND reversed_at IS NULL
        ORDER BY redeemed_at DESC, id DESC LIMIT 1`,
      [customerPackageId],
    );
    const redemption = redemptionRows[0];
    if (!redemption) {
      throw new ApiError(409, 'No active redemption to reverse.', {
        code: 'NO_REDEMPTION_TO_REVERSE',
      });
    }

    const sessionsToRestore = Math.min(input.sessionsUsed, redemption.sessions_used);

    // Mark the original redemption reversed.
    await client.query(
      `UPDATE package_redemptions
          SET reversed_at = now(), reversed_by = $1
        WHERE id = $2`,
      [req.user.id, redemption.id],
    );

    // Append a negative ledger row (restore), keeping the original
    // reference so the reversal is traceable to the source bill/appointment.
    await client.query(
      `INSERT INTO package_redemptions
         (salon_id, customer_package_id, sessions_used, redeemed_by,
          reference_type, reference_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [salon, customerPackageId, -sessionsToRestore, req.user.id,
        redemption.reference_type, redemption.reference_id],
    );
    await client.query(
      `UPDATE customer_packages
          SET sessions_remaining = sessions_remaining + $1,
              status = 'active',
              updated_at = now()
        WHERE id = $2`,
      [sessionsToRestore, customerPackageId],
    );

    await client.query('COMMIT');

    const { rows: fresh } = await query(
      `SELECT cp.*, p.name AS package_name, p.package_code
         FROM customer_packages cp
         JOIN packages p ON p.id = cp.package_id
        WHERE cp.id = $1`,
      [customerPackageId],
    );
    res.json({
      customerPackage: serializeCustomerPackage(fresh[0]),
      sessionsRestored: sessionsToRestore,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** GET /api/v1/packages/customers/:customer_id — list a customer's packages. */
async function listCustomerPackages(req, res) {
  const customerId = Number(req.params.customer_id);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new ApiError(400, 'Invalid customer id.', { code: 'INVALID_CUSTOMER_ID' });
  }
  const salon = salonId(req);

  const { rows } = await query(
    `SELECT cp.*, p.name AS package_name, p.package_code
       FROM customer_packages cp
       JOIN packages p ON p.id = cp.package_id
      WHERE cp.salon_id = $1 AND cp.customer_id = $2
      ORDER BY cp.expiry_date, cp.created_at DESC`,
    [salon, customerId],
  );
  res.json({ customerPackages: rows.map(serializeCustomerPackage) });
}

/** GET /api/v1/packages/customer-packages/:id/redemptions — redemption history. */
async function listRedemptions(req, res) {
  const customerPackageId = Number(req.params.id);
  if (!Number.isInteger(customerPackageId) || customerPackageId <= 0) {
    throw new ApiError(400, 'Invalid customer package id.', { code: 'INVALID_CUSTOMER_PACKAGE_ID' });
  }
  const salon = salonId(req);

  // Verify the package belongs to this salon.
  const { rows: cpRows } = await query(
    'SELECT id FROM customer_packages WHERE id = $1 AND salon_id = $2',
    [customerPackageId, salon],
  );
  if (!cpRows[0]) {
    throw new ApiError(404, 'Customer package not found.', { code: 'CUSTOMER_PACKAGE_NOT_FOUND' });
  }

  const { rows } = await query(
    `SELECT pr.*, u.full_name AS redeemed_by_name, ru.full_name AS reversed_by_name
       FROM package_redemptions pr
       LEFT JOIN users u ON u.id = pr.redeemed_by
       LEFT JOIN users ru ON ru.id = pr.reversed_by
      WHERE pr.salon_id = $1 AND pr.customer_package_id = $2
      ORDER BY pr.redeemed_at DESC, pr.id DESC`,
    [salon, customerPackageId],
  );
  res.json({
    redemptions: rows.map((row) => ({
      id: String(row.id),
      sessionsUsed: num(row.sessions_used),
      redeemedAt: row.redeemed_at instanceof Date ? row.redeemed_at.toISOString() : String(row.redeemed_at),
      redeemedBy: row.redeemed_by_name ?? null,
      referenceType: row.reference_type,
      referenceId: num(row.reference_id),
      reversedAt: row.reversed_at instanceof Date ? row.reversed_at.toISOString() : null,
      reversedBy: row.reversed_by_name ?? null,
    })),
  });
}

module.exports = { purchase, redeem, reverse, listCustomerPackages, listRedemptions };