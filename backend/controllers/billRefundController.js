// T21 — linked refunds for issued sales.
//
// Drafts are cancelled by discarding them (DELETE /bills/:id stays
// draft-only); issued sales are corrected through this ledger instead, so
// deleting a paid invoice can never break the owner's records.
//
// Lifecycle: pending → completed | rejected. Pending refunds RESERVE their
// amount against the bill's refundable total, so overlapping requests and
// excess refunds are rejected at request time. Refunded totals are derived
// from completed rows — never stored on the bill.
//
// Commission/reward reversal: commission earnings are recorded manually per
// period (commissionController) and loyalty/packages do not exist yet
// (T29), so there is no automatic linkage to reverse; the refund ledger and
// net figures below are the authoritative data for the owner's manual
// commission reconciliation. Documented in the T21 execution record.
const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateRefundRequest,
  validateRefundResolution,
} = require('../utils/refundValidation');

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);
const round2 = (value) => Math.round(value * 100) / 100;

/** Load a final bill of this salon under a row lock (caller's transaction). */
async function lockFinalBill(client, salon, billId) {
  const { rows } = await client.query(
    `SELECT id, total, status FROM bills
      WHERE id = $1 AND salon_id = $2
      FOR UPDATE`,
    [billId, salon],
  );
  if (!rows[0]) {
    throw new ApiError(404, 'Bill not found.', { code: 'BILL_NOT_FOUND' });
  }
  if (rows[0].status !== 'final') {
    throw new ApiError(409, 'Discard the draft instead — refunds are for issued sales.', {
      code: 'BILL_NOT_FINAL',
    });
  }
  return rows[0];
}

/** Derived refund state for a bill: completed/pending totals + net. */
async function refundState(client, billId) {
  const { rows } = await client.query(
    `SELECT
       COALESCE(SUM(amount) FILTER (WHERE status = 'completed'), 0) AS completed,
       COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0) AS pending
     FROM bill_refunds
     WHERE bill_id = $1`,
    [billId],
  );
  const completed = round2(num(rows[0].completed));
  const pending = round2(num(rows[0].pending));
  return { completed, pending };
}

function serializeRefund(row) {
  return {
    id: String(row.id),
    billId: String(row.bill_id),
    amount: num(row.amount),
    reason: row.reason,
    method: row.method,
    status: row.status,
    requestedBy: row.requested_by == null ? null : String(row.requested_by),
    resolvedBy: row.resolved_by == null ? null : String(row.resolved_by),
    resolutionNote: row.resolution_note,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    resolvedAt: row.resolved_at instanceof Date ? row.resolved_at.toISOString() : null,
  };
}

/** POST /api/v1/bills/:id/refunds — request a partial or full refund.
 *  Body: { amount: number, reason: string, method?: 'cash'|'card'|'upi' }
 *  Owner/admin only (money out requires authorisation — T06 model).
 */
async function createRefund(req, res) {
  const billId = Number(req.params.id);
  if (!Number.isInteger(billId) || billId <= 0) {
    throw new ApiError(400, 'Invalid bill id.', { code: 'INVALID_BILL_ID' });
  }
  const input = validateRefundRequest(req.body);
  const salon = salonId(req);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const bill = await lockFinalBill(client, salon, billId);

    // Pending refunds reserve their amount: request + completed + pending
    // can never exceed the bill total (rejects excess and repeated asks).
    const { completed, pending } = await refundState(client, billId);
    const refundable = round2(num(bill.total) - completed - pending);
    if (input.amount > refundable) {
      throw new ApiError(409, `Refund exceeds the refundable amount (₹${refundable} left).`, {
        code: 'REFUND_EXCEEDS_REMAINING',
      });
    }

    const { rows } = await client.query(
      `INSERT INTO bill_refunds (salon_id, bill_id, amount, reason, method, requested_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [salon, billId, input.amount, input.reason, input.method, req.user.id],
    );
    await client.query('COMMIT');
    res.status(201).json({ refund: serializeRefund(rows[0]) });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** GET /api/v1/bills/:id/refunds — ledger + derived net figures.
 *  Pending refunds stay visible here until resolved.
 */
async function listRefunds(req, res) {
  const billId = Number(req.params.id);
  if (!Number.isInteger(billId) || billId <= 0) {
    throw new ApiError(400, 'Invalid bill id.', { code: 'INVALID_BILL_ID' });
  }
  const salon = salonId(req);

  const { rows: billRows } = await query(
    'SELECT id, total FROM bills WHERE id = $1 AND salon_id = $2',
    [billId, salon],
  );
  if (!billRows[0]) {
    throw new ApiError(404, 'Bill not found.', { code: 'BILL_NOT_FOUND' });
  }

  const { rows } = await query(
    `SELECT * FROM bill_refunds WHERE bill_id = $1 ORDER BY created_at DESC, id DESC`,
    [billId],
  );
  const state = await refundState(pool, billId);
  const total = round2(num(billRows[0].total));

  res.json({
    refunds: rows.map(serializeRefund),
    summary: {
      billId: String(billId),
      total,
      refundedTotal: state.completed,
      pendingTotal: state.pending,
      // Net sales for this bill after completed refunds.
      netTotal: round2(total - state.completed),
    },
  });
}

/** POST /api/v1/bills/:id/refunds/:refundId/resolve — owner decision.
 *  Body: { action: 'completed'|'rejected', note?: string }
 *  Only a pending refund can be resolved (repeating is a 409, never a
 *  double payout). Completing a full refund flips the bill to 'refunded'.
 */
async function resolveRefund(req, res) {
  const billId = Number(req.params.id);
  const refundId = Number(req.params.refundId);
  if (!Number.isInteger(billId) || billId <= 0
    || !Number.isInteger(refundId) || refundId <= 0) {
    throw new ApiError(400, 'Invalid id.', { code: 'INVALID_ID' });
  }
  const input = validateRefundResolution(req.body);
  const salon = salonId(req);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const bill = await lockFinalBill(client, salon, billId);

    const { rows: refundRows } = await client.query(
      `SELECT * FROM bill_refunds WHERE id = $1 AND bill_id = $2 AND salon_id = $3`,
      [refundId, billId, salon],
    );
    if (!refundRows[0]) {
      throw new ApiError(404, 'Refund not found.', { code: 'REFUND_NOT_FOUND' });
    }
    if (refundRows[0].status !== 'pending') {
      throw new ApiError(409, 'This refund was already resolved.', {
        code: 'REFUND_ALREADY_RESOLVED',
      });
    }

    // Guarded flip: only a pending refund moves, exactly once.
    const { rows: flipped } = await client.query(
      `UPDATE bill_refunds
          SET status = $2, resolved_by = $3, resolution_note = $4, resolved_at = now()
        WHERE id = $1 AND status = 'pending'
        RETURNING *`,
      [refundId, input.action, req.user.id, input.note],
    );
    if (!flipped[0]) {
      throw new ApiError(409, 'This refund was already resolved.', {
        code: 'REFUND_ALREADY_RESOLVED',
      });
    }

    // A fully refunded bill is marked 'refunded' (payment_status enum from
    // migration 037 already allows it). Partial refunds leave the status
    // untouched — the sale stays on the books, net of the refund.
    if (input.action === 'completed') {
      const { completed } = await refundState(client, billId);
      if (completed >= num(bill.total)) {
        await client.query(
          `UPDATE bills SET payment_status = 'refunded' WHERE id = $1`,
          [billId],
        );
      }
    }

    await client.query('COMMIT');

    const state = await refundState(pool, billId);
    res.json({
      refund: serializeRefund(flipped[0]),
      summary: {
        billId: String(billId),
        total: round2(num(bill.total)),
        refundedTotal: state.completed,
        pendingTotal: state.pending,
        netTotal: round2(num(bill.total) - state.completed),
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { createRefund, listRefunds, resolveRefund };