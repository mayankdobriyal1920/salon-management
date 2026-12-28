// T23 — close the day with a cash count.
//
// The owner's one trustworthy figure: expected drawer cash derived from
// records that already exist —
//   expected = opening cash
//            + cash collections (confirmed cash payments − change given)
//            − cash refunds (completed, cash method, dated in salon local time)
//            − cash outflows (T22 paid cash entries: expenses, withdrawals,
//              advances, supplier payments)
//
// Sales-side facts (UPI/card totals, pending balance, customer dues,
// outflow breakdown) are reported separately and frozen into the closing
// snapshot; they never feed the drawer maths. Closing freezes the row;
// later corrections are dated on their own day and never rewrite a closed
// day. Reopening is authorised and recorded; re-closing bumps close_count.
//
// Business day = `bills.bill_date` / `expenses.expense_date` (already the
// salon-local trading day) and salon-timezone dates for refund timestamps.
const { query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateClose,
  validateReopen,
  validateHistory,
} = require('../utils/dayCloseValidation');

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);
const round2 = (value) => Math.round(value * 100) / 100;

async function salonTimezone(salon) {
  const { rows } = await query(
    'SELECT timezone FROM salons WHERE id = $1',
    [salon],
  );
  return rows[0]?.timezone || 'Asia/Kolkata';
}

/** Today's business date in the salon's own timezone. */
async function salonToday(salon) {
  const tz = await salonTimezone(salon);
  const { rows } = await query('SELECT (now() AT TIME ZONE $1)::date AS d', [tz]);
  return String(rows[0].d);
}

/** Compute the full reconciliation for one business day (no writes). */
async function computeReconciliation(salon, date) {
  const tz = await salonTimezone(salon);

  // --- Bills: billed total, change, per-method confirmed collections ---
  const { rows: billRows } = await query(
    `SELECT COALESCE(SUM(b.total), 0) AS billed
       FROM bills b
      WHERE b.salon_id = $1 AND b.bill_date = $2 AND b.status = 'final'`,
    [salon, date],
  );
  const billedTotal = round2(num(billRows[0].billed));

  const { rows: methodRows } = await query(
    `SELECT p.method, COALESCE(SUM(p.amount), 0) AS total
       FROM bill_payments p
       JOIN bills b ON b.id = p.bill_id
      WHERE b.salon_id = $1 AND b.bill_date = $2 AND b.status = 'final'
        AND p.status = 'confirmed'
      GROUP BY p.method`,
    [salon, date],
  );
  const byMethod = { cash: 0, upi: 0, card: 0 };
  for (const row of methodRows) byMethod[row.method] = round2(num(row.total));

  // Change given reduces net cash collections — but only on bills where a
  // confirmed CASH payment exists (change is meaningless for digital tenders).
  const { rows: changeRows } = await query(
    `SELECT COALESCE(SUM(b.change_due), 0) AS change_total
       FROM bills b
      WHERE b.salon_id = $1 AND b.bill_date = $2 AND b.status = 'final'
        AND EXISTS (
          SELECT 1 FROM bill_payments p
           WHERE p.bill_id = b.id AND p.status = 'confirmed' AND p.method = 'cash'
        )`,
    [salon, date],
  );
  const changeGiven = round2(num(changeRows[0].change_total));
  const cashCollections = round2(Math.max(0, byMethod.cash - changeGiven));

  // Pending (uncollected) balance across the day's final bills.
  const { rows: pendingRows } = await query(
    `SELECT COALESCE(SUM(GREATEST(0, b.total - COALESCE(pc.paid, 0))), 0) AS pending
       FROM bills b
       LEFT JOIN (
         SELECT bill_id, SUM(amount) AS paid
           FROM bill_payments WHERE status = 'confirmed' GROUP BY bill_id
       ) pc ON pc.bill_id = b.id
      WHERE b.salon_id = $1 AND b.bill_date = $2 AND b.status = 'final'`,
    [salon, date],
  );
  const pendingBalance = round2(num(pendingRows[0].pending));

  // --- Cash refunds completed on this business day (salon-local time) ---
  const { rows: refundRows } = await query(
    `SELECT COALESCE(SUM(r.amount), 0) AS cash_refunds,
            COUNT(*) FILTER (WHERE r.method = 'cash')::int AS cash_count,
            COUNT(*)::int AS total_count
       FROM bill_refunds r
      WHERE r.salon_id = $1 AND r.status = 'completed'
        AND (COALESCE(r.resolved_at, r.created_at) AT TIME ZONE $3)::date = $2::date`,
    [salon, date, tz],
  );
  const cashRefunds = round2(num(refundRows[0].cash_refunds));

  // --- Cash outflows by T22 entry type (paid, non-cancelled, Cash method) ---
  const { rows: outflowRows } = await query(
    `SELECT entry_type, COALESCE(SUM(amount), 0) AS total
       FROM expenses
      WHERE salon_id = $1 AND expense_date = $2
        AND status <> 'cancelled' AND payment_method = 'Cash'
      GROUP BY entry_type`,
    [salon, date],
  );
  const outflowByType = {};
  let cashOutflows = 0;
  for (const row of outflowRows) {
    outflowByType[row.entry_type] = round2(num(row.total));
    cashOutflows += num(row.total);
  }
  cashOutflows = round2(cashOutflows);

  // --- Customer dues (udhaar) outstanding — T19 derived balances, current ---
  const { rows: duesRows } = await query(
    `SELECT COALESCE(SUM(GREATEST(0, x.billed - x.advances - x.payments)), 0) AS dues
       FROM (
         SELECT u.id,
           COALESCE((SELECT SUM(b.total) FROM bills b
                      WHERE b.customer_id = u.id AND b.salon_id = u.salon_id
                        AND b.status = 'final'), 0) AS billed,
           COALESCE((SELECT SUM(d.amount) FROM customer_dues d
                      WHERE d.customer_id = u.id AND d.salon_id = u.salon_id
                        AND d.type = 'advance'), 0) AS advances,
           COALESCE((SELECT SUM(d.amount) FROM customer_dues d
                      WHERE d.customer_id = u.id AND d.salon_id = u.salon_id
                        AND d.type = 'payment'), 0) AS payments
         FROM app_users u
         WHERE u.salon_id = $1
       ) x`,
    [salon],
  );
  const duesBalance = round2(num(duesRows[0].dues));

  return {
    closingDate: date,
    timezone: tz,
    // Sales side (reference only).
    billedTotal,
    cashCollections,
    upiCollections: byMethod.upi,
    cardCollections: byMethod.card,
    changeGiven,
    pendingBalance,
    duesBalance,
    // Drawer side.
    cashRefunds,
    cashOutflows,
    components: {
      refundCount: num(refundRows[0].total_count),
      cashRefundCount: num(refundRows[0].cash_count),
      outflowByType,
    },
  };
}

const CLOSING_COLUMNS = `
  id, salon_id, to_char(closing_date, 'YYYY-MM-DD') AS closing_date,
  opening_cash, cash_collections, cash_refunds, cash_outflows, expected_cash,
  counted_cash, difference, discrepancy_reason, components, status,
  close_count,
  first_closed_at, closed_at, closed_by,
  reopened_at, reopened_by, reopen_reason`;

function serializeClosing(row) {
  return {
    id: String(row.id),
    closingDate: row.closing_date,
    openingCash: num(row.opening_cash),
    cashCollections: num(row.cash_collections),
    cashRefunds: num(row.cash_refunds),
    cashOutflows: num(row.cash_outflows),
    expectedCash: num(row.expected_cash),
    countedCash: row.counted_cash == null ? null : num(row.counted_cash),
    difference: row.difference == null ? null : num(row.difference),
    discrepancyReason: row.discrepancy_reason ?? null,
    components: row.components ?? {},
    status: row.status,
    closeCount: Number(row.close_count),
    firstClosedAt: row.first_closed_at instanceof Date ? row.first_closed_at.toISOString() : String(row.first_closed_at),
    closedAt: row.closed_at instanceof Date ? row.closed_at.toISOString() : String(row.closed_at),
    reopenedAt: row.reopened_at instanceof Date ? row.reopened_at.toISOString() : null,
    reopenReason: row.reopen_reason ?? null,
  };
}

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(400, 'Invalid closing id.', { code: 'INVALID_CLOSING_ID' });
  }
  return id;
}

/** GET /api/v1/day-close/preview?date=YYYY-MM-DD&openingCash= — live figures.
 *  openingCash defaults to 0; expected = opening + collections − refunds − outflows.
 */
async function preview(req, res) {
  const salon = salonId(req);
  const dateRaw = req.query.date;
  const date = dateRaw && /^\d{4}-\d{2}-\d{2}$/.test(String(dateRaw))
    ? String(dateRaw)
    : await salonToday(salon);

  const openingRaw = Number(req.query.openingCash ?? 0);
  const openingCash = Number.isFinite(openingRaw) && openingRaw >= 0
    ? round2(openingRaw)
    : 0;

  const reconciliation = await computeReconciliation(salon, date);
  const expectedCash = round2(
    openingCash + reconciliation.cashCollections
    - reconciliation.cashRefunds - reconciliation.cashOutflows,
  );

  const { rows } = await query(
    `SELECT ${CLOSING_COLUMNS} FROM day_closings
      WHERE salon_id = $1 AND closing_date = $2`,
    [salon, date],
  );

  res.json({
    reconciliation: { ...reconciliation, openingCash, expectedCash },
    closing: rows[0] ? serializeClosing(rows[0]) : null,
  });
}

/** POST /api/v1/day-close/close — freeze the day with the counted cash.
 *  Body: { closingDate?, openingCash, countedCash, discrepancyReason? }
 *  A non-zero difference REQUIRES a recorded reason. A closed day cannot be
 *  re-closed (409) until it is reopened with a reason.
 */
async function close(req, res) {
  const input = validateClose(req.body);
  const salon = salonId(req);
  const date = input.closingDate ?? (await salonToday(salon));

  const reconciliation = await computeReconciliation(salon, date);
  const expectedCash = round2(
    input.openingCash + reconciliation.cashCollections
    - reconciliation.cashRefunds - reconciliation.cashOutflows,
  );
  const difference = round2(input.countedCash - expectedCash);

  if (difference !== 0 && !input.discrepancyReason) {
    throw new ApiError(400, 'Validation failed', {
      code: 'VALIDATION_ERROR',
      fieldErrors: {
        discrepancyReason: 'Counted cash differs from expected — record why.',
      },
    });
  }

  const { rows: existing } = await query(
    `SELECT id, status FROM day_closings WHERE salon_id = $1 AND closing_date = $2`,
    [salon, date],
  );
  if (existing[0] && existing[0].status === 'closed') {
    throw new ApiError(409, 'This day is already closed. Reopen it first to correct the count.', {
      code: 'DAY_ALREADY_CLOSED',
    });
  }

  const components = {
    ...reconciliation.components,
    billedTotal: reconciliation.billedTotal,
    cashCollections: reconciliation.cashCollections,
    upiCollections: reconciliation.upiCollections,
    cardCollections: reconciliation.cardCollections,
    changeGiven: reconciliation.changeGiven,
    pendingBalance: reconciliation.pendingBalance,
    duesBalance: reconciliation.duesBalance,
  };

  let saved;
  if (existing[0]) {
    // Re-closing a reopened day: keep the audit trail (close_count,
    // first_closed_at) and refresh the snapshot.
    const { rows } = await query(
      `UPDATE day_closings
          SET opening_cash = $3, cash_collections = $4, cash_refunds = $5,
              cash_outflows = $6, expected_cash = $7, counted_cash = $8,
              difference = $9, discrepancy_reason = $10, components = $11,
              status = 'closed', close_count = close_count + 1,
              closed_at = now(), closed_by = $12, updated_at = now()
        WHERE id = $1 AND salon_id = $2
        RETURNING ${CLOSING_COLUMNS}`,
      [existing[0].id, salon, input.openingCash, reconciliation.cashCollections,
        reconciliation.cashRefunds, reconciliation.cashOutflows, expectedCash,
        input.countedCash, difference, input.discrepancyReason,
        JSON.stringify(components), req.user.id],
    );
    saved = rows[0];
  } else {
    const { rows } = await query(
      `INSERT INTO day_closings
         (salon_id, closing_date, opening_cash, cash_collections, cash_refunds,
          cash_outflows, expected_cash, counted_cash, difference,
          discrepancy_reason, components, closed_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING ${CLOSING_COLUMNS}`,
      [salon, date, input.openingCash, reconciliation.cashCollections,
        reconciliation.cashRefunds, reconciliation.cashOutflows, expectedCash,
        input.countedCash, difference, input.discrepancyReason,
        JSON.stringify(components), req.user.id],
    );
    saved = rows[0];
  }

  res.status(201).json({ closing: serializeClosing(saved) });
}

/** GET /api/v1/day-close/history?from&to — closed (and reopened) days. */
async function history(req, res) {
  const salon = salonId(req);
  const { from, to } = validateHistory(req.body, req.query);

  let sql = `SELECT ${CLOSING_COLUMNS} FROM day_closings WHERE salon_id = $1`;
  const params = [salon];
  if (from) { params.push(from); sql += ` AND closing_date >= $${params.length}`; }
  if (to) { params.push(to); sql += ` AND closing_date <= $${params.length}`; }
  sql += ' ORDER BY closing_date DESC, id DESC';

  const { rows } = await query(sql, params);
  res.json({ closings: rows.map(serializeClosing) });
}

/** POST /api/v1/day-close/:id/reopen — authorised, recorded reopening.
 *  Body: { reason }. Only a closed day reopens (409 otherwise); the reason,
 *  actor and timestamp are stored on the row.
 */
async function reopen(req, res) {
  const closingId = parseId(req.params.id);
  const { reason } = validateReopen(req.body);
  const salon = salonId(req);

  const { rows } = await query(
    `UPDATE day_closings
        SET status = 'reopened', reopened_at = now(), reopened_by = $3,
            reopen_reason = $4, updated_at = now()
      WHERE id = $1 AND salon_id = $2 AND status = 'closed'
      RETURNING ${CLOSING_COLUMNS}`,
    [closingId, salon, req.user.id, reason],
  );
  if (!rows[0]) {
    const { rows: current } = await query(
      'SELECT status FROM day_closings WHERE id = $1 AND salon_id = $2',
      [closingId, salon],
    );
    if (!current[0]) {
      throw new ApiError(404, 'Day closing not found.', { code: 'CLOSING_NOT_FOUND' });
    }
    throw new ApiError(409, 'This day is not closed.', { code: 'DAY_NOT_CLOSED' });
  }
  res.json({ closing: serializeClosing(rows[0]) });
}

module.exports = { preview, close, history, reopen, computeReconciliation };