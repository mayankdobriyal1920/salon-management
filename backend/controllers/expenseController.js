const { query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateCreateExpense,
  validateUpdateExpense,
  validateCancelExpense,
} = require('../utils/expensesValidation');

// Salon expenses. List returns both the rows and derived summary totals so
// the dashboard KPIs always match the visible tenant's data.

function salonId(req) {
  return req.user.salon_id;
}

const STATUS_LABEL = { paid: 'Paid', pending: 'Pending', overdue: 'Overdue', cancelled: 'Cancelled' };
const num = (value) => Number(value ?? 0);

const EXPENSE_COLUMNS = `
  id, expense_number, title, category, amount,
  to_char(expense_date, 'YYYY-MM-DD') AS expense_date,
  payment_method, status, vendor, reference_no, notes, created_at, updated_at,
  entry_type, purchase_order_id, cancelled_at, correction_reason`;

function serializeExpense(row) {
  return {
    id: String(row.id),
    expenseNumber: row.expense_number,
    title: row.title,
    category: row.category,
    amount: num(row.amount),
    expenseDate: row.expense_date,
    paymentMethod: row.payment_method,
    status: STATUS_LABEL[row.status] || row.status,
    storedStatus: row.status,
    vendor: row.vendor,
    referenceNo: row.reference_no,
    notes: row.notes ?? '',
    // T22: classification + correction trail.
    entryType: row.entry_type || 'expense',
    purchaseOrderId: row.purchase_order_id == null ? null : String(row.purchase_order_id),
    cancelledAt: row.cancelled_at instanceof Date ? row.cancelled_at.toISOString() : null,
    correctionReason: row.correction_reason ?? null,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ''),
  };
}

// T22: cancelled rows stay visible in the list but leave every total.
// Expense-scoped keys (total/paid/pending/overdue/thisMonth/byCategory) count
// only entry_type='expense'; cashOutflow/digitalOutflow count ALL paid,
// non-cancelled money-out (any entry type) so day closing (T23) can split
// the drawer impact: cash expenses/withdrawals/advances reduce the drawer,
// digital payments do not.
function summarize(expenses) {
  const month = new Date().toISOString().slice(0, 7);
  const summary = {
    total: 0,
    paid: 0,
    pending: 0,
    overdue: 0,
    thisMonth: 0,
    byCategory: {},
    cashOutflow: 0,
    digitalOutflow: 0,
  };
  for (const expense of expenses) {
    if (expense.storedStatus === 'cancelled') continue;
    if (expense.storedStatus === 'paid') {
      if (expense.paymentMethod === 'Cash') {
        summary.cashOutflow = Number((summary.cashOutflow + expense.amount).toFixed(2));
      } else {
        summary.digitalOutflow = Number((summary.digitalOutflow + expense.amount).toFixed(2));
      }
    }
    if (expense.entryType !== 'expense') continue;
    summary.total = Number((summary.total + expense.amount).toFixed(2));
    summary[expense.storedStatus] = Number(
      ((summary[expense.storedStatus] || 0) + expense.amount).toFixed(2),
    );
    if (expense.expenseDate.startsWith(month)) {
      summary.thisMonth = Number((summary.thisMonth + expense.amount).toFixed(2));
    }
    summary.byCategory[expense.category] = Number(
      ((summary.byCategory[expense.category] || 0) + expense.amount).toFixed(2),
    );
  }
  return summary;
}

const COLUMN_BY_FIELD = {
  expenseNumber: 'expense_number',
  title: 'title',
  category: 'category',
  amount: 'amount',
  expenseDate: 'expense_date',
  paymentMethod: 'payment_method',
  status: 'status',
  vendor: 'vendor',
  referenceNo: 'reference_no',
  notes: 'notes',
  entryType: 'entry_type',
  purchaseOrderId: 'purchase_order_id',
};

function parseExpenseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(400, 'Invalid expense id.', { code: 'INVALID_EXPENSE_ID' });
  }
  return id;
}

/** GET /api/v1/expenses — all expenses + derived summary for the salon. */
async function list(req, res) {
  const { rows } = await query(
    `SELECT ${EXPENSE_COLUMNS} FROM expenses
      WHERE salon_id = $1
      ORDER BY expense_date DESC, created_at DESC, id DESC`,
    [salonId(req)],
  );
  const expenses = rows.map(serializeExpense);
  res.json({ expenses, summary: summarize(expenses) });
}

/** T22: a supplier payment may reference the purchase it settles; the PO
 *  must belong to this salon (the PO-side "counted once" enforcement lands
 *  with T26 — this link is what makes that possible). */
async function assertPurchaseOrderInSalon(salon, purchaseOrderId) {
  if (purchaseOrderId == null) return;
  const { rows } = await query(
    'SELECT 1 FROM purchase_orders WHERE id = $1 AND salon_id = $2',
    [purchaseOrderId, salon],
  );
  if (!rows[0]) {
    throw new ApiError(400, 'Validation failed', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { purchaseOrderId: 'Invalid purchase order.' },
    });
  }
}

// POST /api/v1/expenses — multipart: expenseNumber, title, category, amount,
// expenseDate, paymentMethod, status, vendor, referenceNo, notes,
// entryType?, purchaseOrderId?
async function create(req, res) {
  const input = validateCreateExpense(req.body);
  const salon = salonId(req);
  await assertPurchaseOrderInSalon(salon, input.purchaseOrderId);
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
  try {
    const { rows } = await query(
      `INSERT INTO expenses (${columns.join(', ')})
       VALUES (${placeholders.join(', ')})
       RETURNING ${EXPENSE_COLUMNS}`,
      values,
    );
    res.status(201).json({ expense: serializeExpense(rows[0]) });
  } catch (err) {
    if (err.code === '23505') {
      const message = 'An expense with this number already exists.';
      throw new ApiError(409, message, {
        code: 'EXPENSE_NUMBER_IN_USE',
        fieldErrors: { expenseNumber: message },
      });
    }
    throw err;
  }
}

// PATCH /api/v1/expenses/:id — partial edit (including status changes).
// Cancelled entries are immutable: a correction is the only way back, and
// re-opening a cancelled row would break the audit trail.
async function update(req, res) {
  const expenseId = parseExpenseId(req.params.id);
  const salon = salonId(req);
  const patch = validateUpdateExpense(req.body);

  const { rows: existing } = await query(
    'SELECT status FROM expenses WHERE id = $1 AND salon_id = $2',
    [expenseId, salon],
  );
  if (!existing[0]) {
    throw new ApiError(404, 'Expense not found.', { code: 'EXPENSE_NOT_FOUND' });
  }
  if (existing[0].status === 'cancelled') {
    throw new ApiError(409, 'This expense was cancelled — the correction stays on record.', {
      code: 'EXPENSE_CANCELLED',
    });
  }
  if (patch.purchaseOrderId !== undefined) {
    await assertPurchaseOrderInSalon(salon, patch.purchaseOrderId);
  }

  const sets = [];
  const values = [];
  for (const [field, column] of Object.entries(COLUMN_BY_FIELD)) {
    if (patch[field] !== undefined) {
      values.push(patch[field]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (!sets.length) {
    const { rows: current } = await query(
      `SELECT ${EXPENSE_COLUMNS} FROM expenses WHERE id = $1 AND salon_id = $2`,
      [expenseId, salon],
    );
    if (!current[0]) {
      throw new ApiError(404, 'Expense not found.', { code: 'EXPENSE_NOT_FOUND' });
    }
    return res.json({ expense: serializeExpense(current[0]) });
  }
  values.push(expenseId, salon);
  try {
    const { rows } = await query(
      `UPDATE expenses SET ${sets.join(', ')}, updated_at = now()
        WHERE id = $${values.length - 1} AND salon_id = $${values.length}
        RETURNING ${EXPENSE_COLUMNS}`,
      values,
    );
    if (!rows[0]) {
      throw new ApiError(404, 'Expense not found.', { code: 'EXPENSE_NOT_FOUND' });
    }
    res.json({ expense: serializeExpense(rows[0]) });
  } catch (err) {
    if (err.code === '23505') {
      const message = 'An expense with this number already exists.';
      throw new ApiError(409, message, {
        code: 'EXPENSE_NUMBER_IN_USE',
        fieldErrors: { expenseNumber: message },
      });
    }
    throw err;
  }
}

/** POST /api/v1/expenses/:id/cancel — T22 correction-based undo.
 *  Body: { reason } — recorded with the cancelling user and timestamp.
 *  The row stays visible (audit trail, day-close reconciliation) but leaves
 *  every total. Repeating the cancel is a 409, never a double correction.
 */
async function cancel(req, res) {
  const expenseId = parseExpenseId(req.params.id);
  const { reason } = validateCancelExpense(req.body);
  const salon = salonId(req);

  // Guarded flip: only a non-cancelled row moves, exactly once.
  const { rows } = await query(
    `UPDATE expenses
        SET status = 'cancelled', cancelled_at = now(), cancelled_by = $3,
            correction_reason = $4, updated_at = now()
      WHERE id = $1 AND salon_id = $2 AND status <> 'cancelled'
      RETURNING ${EXPENSE_COLUMNS}`,
    [expenseId, salon, req.user.id, reason],
  );
  if (!rows[0]) {
    // Distinguish "already cancelled" from "not found" for clear UI copy.
    const { rows: current } = await query(
      'SELECT status FROM expenses WHERE id = $1 AND salon_id = $2',
      [expenseId, salon],
    );
    if (!current[0]) {
      throw new ApiError(404, 'Expense not found.', { code: 'EXPENSE_NOT_FOUND' });
    }
    throw new ApiError(409, 'This expense is already cancelled.', {
      code: 'EXPENSE_ALREADY_CANCELLED',
    });
  }
  res.json({ expense: serializeExpense(rows[0]) });
}

/** DELETE /api/v1/expenses/:id — blocked (T22).
 *  Money-out records are corrected, never destroyed: day-end reconciliation
 *  (T23) and the audit trail depend on cancelled-but-visible entries.
 */
async function remove(req, res) {
  const expenseId = parseExpenseId(req.params.id);
  const { rows } = await query(
    'SELECT id FROM expenses WHERE id = $1 AND salon_id = $2',
    [expenseId, salonId(req)],
  );
  if (!rows[0]) {
    throw new ApiError(404, 'Expense not found.', { code: 'EXPENSE_NOT_FOUND' });
  }
  throw new ApiError(409, 'Expenses are corrected, not deleted — cancel the entry with a reason instead.', {
    code: 'EXPENSE_USE_CORRECTION',
  });
}

module.exports = { list, create, update, cancel, remove };