const { query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateCreateExpense,
  validateUpdateExpense,
} = require('../utils/expensesValidation');

// Salon expenses. List returns both the rows and derived summary totals so
// the dashboard KPIs always match the visible tenant's data.

function salonId(req) {
  return req.user.salon_id;
}

const STATUS_LABEL = { paid: 'Paid', pending: 'Pending', overdue: 'Overdue' };
const num = (value) => Number(value ?? 0);

const EXPENSE_COLUMNS = `
  id, expense_number, title, category, amount,
  to_char(expense_date, 'YYYY-MM-DD') AS expense_date,
  payment_method, status, vendor, reference_no, notes, created_at, updated_at`;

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
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ''),
  };
}

function summarize(expenses) {
  const month = new Date().toISOString().slice(0, 7);
  const summary = {
    total: 0,
    paid: 0,
    pending: 0,
    overdue: 0,
    thisMonth: 0,
    byCategory: {},
  };
  for (const expense of expenses) {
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

// POST /api/v1/expenses — multipart: expenseNumber, title, category, amount,
// expenseDate, paymentMethod, status, vendor, referenceNo, notes.
async function create(req, res) {
  const input = validateCreateExpense(req.body);
  const salon = salonId(req);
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
async function update(req, res) {
  const expenseId = parseExpenseId(req.params.id);
  const salon = salonId(req);
  const patch = validateUpdateExpense(req.body);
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

/** DELETE /api/v1/expenses/:id */
async function remove(req, res) {
  const expenseId = parseExpenseId(req.params.id);
  const { rowCount } = await query(
    'DELETE FROM expenses WHERE id = $1 AND salon_id = $2',
    [expenseId, salonId(req)],
  );
  if (!rowCount) {
    throw new ApiError(404, 'Expense not found.', { code: 'EXPENSE_NOT_FOUND' });
  }
  res.json({ message: 'Expense deleted.' });
}

module.exports = { list, create, update, remove };