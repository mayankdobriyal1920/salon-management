const { query } = require('../db/pool');
const ApiError = require('../utils/ApiError');

// Reports & Analytics — live aggregations over the salon's existing data.
// One endpoint returns all 7 report datasets for a date window so the
// dashboard tabs switch instantly without extra round-trips.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function dayOffset(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function parseRange(q = {}) {
  const today = dayOffset(0);
  const from = typeof q.from === 'string' && q.from.trim() ? q.from.trim() : dayOffset(-29);
  const to = typeof q.to === 'string' && q.to.trim() ? q.to.trim() : today;
  if (!DATE_RE.test(from) || !DATE_RE.test(to)) {
    throw new ApiError(400, 'Use YYYY-MM-DD for from/to dates.', { code: 'INVALID_DATE_RANGE' });
  }
  if (from > to) {
    throw new ApiError(400, 'End date must be on or after the start date.', {
      code: 'INVALID_DATE_RANGE',
      fieldErrors: { to: 'End date must be on or after the start date.' },
    });
  }
  return { from, to };
}

const num = (value) => Number(value ?? 0);
const rows = (result) => result.rows;

function sumBy(list, key, valueKey = 'amount') {
  return list.reduce((map, row) => {
    const keyValue = row[key] ?? 'Unknown';
    map[keyValue] = num(map[keyValue]) + num(row[valueKey]);
    return map;
  }, {});
}

/** GET /api/v1/reports?from=YYYY-MM-DD&to=YYYY-MM-DD */
async function get(req, res) {
  const salon = req.user.salon_id;
  const { from, to } = parseRange(req.query);
  const params = [salon, from, to];

  const [
    billTotals, byMethod, daily, topServices, discountRows,
    apptStatus, apptType, apptWeekday, apptStaff,
    customerTotals, newCustomers, repeatCustomers, topCustomers,
    expenseStatus, expenseCategory, expenseMethod, topExpenses,
    inventoryTotals, categoryStock, topValueProducts, movementCounts,
    attendanceRows, staffCount,
  ] = await Promise.all([
    // Sales / revenue
    query(
      `SELECT COUNT(*) AS bills, COALESCE(SUM(total), 0) AS revenue,
              COALESCE(SUM(discount), 0) AS discount, COALESCE(AVG(total), 0) AS avg_bill
         FROM bills WHERE salon_id = $1 AND bill_date BETWEEN $2 AND $3`, params),
    query(
      `SELECT payment_method AS key, COUNT(*) AS count, COALESCE(SUM(total), 0) AS amount
         FROM bills WHERE salon_id = $1 AND bill_date BETWEEN $2 AND $3
        GROUP BY 1 ORDER BY amount DESC`, params),
    query(
      `SELECT day, SUM(revenue) AS revenue, SUM(expenses) AS expenses FROM (
         SELECT bill_date AS day, total AS revenue, 0::numeric AS expenses
           FROM bills WHERE salon_id = $1 AND bill_date BETWEEN $2 AND $3
         UNION ALL
         SELECT expense_date AS day, 0::numeric AS revenue, amount AS expenses
           FROM expenses WHERE salon_id = $1 AND expense_date BETWEEN $2 AND $3
       ) t GROUP BY day ORDER BY day`, params),
    query(
      `SELECT bi.name, SUM(bi.quantity) AS qty, SUM(bi.price * bi.quantity) AS revenue
         FROM bill_items bi JOIN bills b ON b.id = bi.bill_id
        WHERE b.salon_id = $1 AND b.bill_date BETWEEN $2 AND $3
        GROUP BY bi.name ORDER BY revenue DESC LIMIT 8`, params),
    query(
      `SELECT customer_name, customer_phone, SUM(discount) AS discount
         FROM bills WHERE salon_id = $1 AND bill_date BETWEEN $2 AND $3 AND discount > 0
        GROUP BY 1, 2 ORDER BY discount DESC LIMIT 5`, params),

    // Appointments
    query(
      `SELECT status AS key, COUNT(*) AS count, COALESCE(SUM(total_price), 0) AS amount
         FROM appointments WHERE salon_id = $1 AND appointment_date BETWEEN $2 AND $3
        GROUP BY 1`, params),
    query(
      `SELECT customer_type AS key, COUNT(*) AS count
         FROM appointments WHERE salon_id = $1 AND appointment_date BETWEEN $2 AND $3
        GROUP BY 1`, params),
    query(
      `SELECT to_char(appointment_date, 'Dy') AS day, COUNT(*) AS count
         FROM appointments WHERE salon_id = $1 AND appointment_date BETWEEN $2 AND $3
        GROUP BY 1, extract(dow from appointment_date) ORDER BY extract(dow from appointment_date)`, params),
    query(
      `SELECT s.id, s.name, s.staff_type, COUNT(a.id) AS appointments,
              COALESCE(SUM(a.total_price) FILTER (WHERE a.status = 'completed'), 0) AS revenue
         FROM staff s
         LEFT JOIN appointments a
           ON a.staff_id = s.id AND a.salon_id = $1 AND a.appointment_date BETWEEN $2 AND $3
        WHERE s.salon_id = $1 AND s.is_active
        GROUP BY s.id, s.name, s.staff_type
        ORDER BY appointments DESC, revenue DESC LIMIT 10`, params),

    // Customers
    query('SELECT COUNT(*) AS total FROM app_users WHERE salon_id = $1', [salon]),
    query(
      `SELECT COUNT(*) AS total FROM app_users
        WHERE salon_id = $1 AND created_at::date BETWEEN $2 AND $3`, params),
    query(
      `SELECT COUNT(*) AS total FROM (
         SELECT customer_phone FROM bills
          WHERE salon_id = $1 AND bill_date BETWEEN $2 AND $3 AND customer_phone IS NOT NULL
          GROUP BY customer_phone HAVING COUNT(*) >= 2
       ) repeat`, params),
    query(
      `SELECT customer_name, customer_phone, COUNT(*) AS visits,
              COALESCE(SUM(total), 0) AS spend
         FROM bills WHERE salon_id = $1 AND bill_date BETWEEN $2 AND $3
          AND customer_name IS NOT NULL
        GROUP BY 1, 2 ORDER BY spend DESC, visits DESC LIMIT 8`, params),

    // Expenses
    query(
      `SELECT status AS key, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount
         FROM expenses WHERE salon_id = $1 AND expense_date BETWEEN $2 AND $3
        GROUP BY 1`, params),
    query(
      `SELECT category AS key, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount
         FROM expenses WHERE salon_id = $1 AND expense_date BETWEEN $2 AND $3
        GROUP BY 1 ORDER BY amount DESC`, params),
    query(
      `SELECT payment_method AS key, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount
         FROM expenses WHERE salon_id = $1 AND expense_date BETWEEN $2 AND $3
        GROUP BY 1 ORDER BY amount DESC`, params),
    query(
      `SELECT expense_number, title, category, amount, expense_date, status, payment_method
         FROM expenses WHERE salon_id = $1 AND expense_date BETWEEN $2 AND $3
        ORDER BY amount DESC LIMIT 8`, params),

    // Inventory
    query(
      `SELECT COUNT(*) AS products, COALESCE(SUM(quantity * unit_cost), 0) AS stock_value,
              COUNT(*) FILTER (WHERE quantity = 0) AS out_of_stock,
              COUNT(*) FILTER (WHERE quantity > 0 AND quantity < reorder_level) AS low_stock,
              COUNT(*) FILTER (WHERE expiry_date BETWEEN $2 AND $3) AS expiring_in_range,
              COUNT(*) FILTER (WHERE expiry_date BETWEEN current_date AND current_date + 30) AS expiring_soon
         FROM inventory_products WHERE salon_id = $1`, params),
    query(
      `SELECT category AS key, COUNT(*) AS count,
              COALESCE(SUM(quantity * unit_cost), 0) AS amount
         FROM inventory_products WHERE salon_id = $1 GROUP BY 1 ORDER BY amount DESC`, [salon]),
    query(
      `SELECT name, sku, quantity, unit, unit_cost, (quantity * unit_cost) AS value
         FROM inventory_products WHERE salon_id = $1
        ORDER BY value DESC LIMIT 8`, [salon]),
    query(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(change_amount) FILTER (WHERE change_amount > 0), 0) AS stock_in,
              COALESCE(SUM(change_amount) FILTER (WHERE change_amount < 0), 0) AS stock_out
         FROM inventory_movements WHERE salon_id = $1 AND created_at::date BETWEEN $2 AND $3`, params),

    // Staff attendance
    query(
      `SELECT status AS key, COUNT(*) AS count
         FROM attendance WHERE salon_id = $1 AND day BETWEEN $2 AND $3 GROUP BY 1`, params),
    query('SELECT COUNT(*) AS total FROM staff WHERE salon_id = $1 AND is_active', [salon]),
  ]);

  const bill = rows(billTotals)[0];
  const revenue = num(bill.revenue);
  const expensesTotal = Object.values(sumBy(rows(expenseStatus), 'key')).reduce((a, b) => a + b, 0);
  const appts = rows(apptStatus);
  const totalAppts = appts.reduce((sum, row) => sum + num(row.count), 0);
  const completedAppts = appts.find((row) => row.key === 'completed')?.count ?? 0;
  const inv = rows(inventoryTotals)[0];

  res.json({
    range: { from, to },
    overview: {
      revenue,
      billCount: num(bill.bills),
      avgBill: num(bill.avg_bill),
      discount: num(bill.discount),
      expenses: expensesTotal,
      netProfit: Number((revenue - expensesTotal).toFixed(2)),
      appointments: totalAppts,
      completedAppointments: num(completedAppts),
      completionRate: totalAppts ? Math.round((num(completedAppts) / totalAppts) * 100) : 0,
      activeCustomers: num(rows(customerTotals)[0].total),
      lowStock: num(inv.low_stock),
      outOfStock: num(inv.out_of_stock),
      stockValue: num(inv.stock_value),
      daily: rows(daily).map((row) => ({
        date: row.day, revenue: num(row.revenue), expenses: num(row.expenses),
      })),
    },
    sales: {
      revenue,
      billCount: num(bill.bills),
      avgBill: num(bill.avg_bill),
      discount: num(bill.discount),
      byPaymentMethod: rows(byMethod).map((row) => ({ key: row.key, count: num(row.count), amount: num(row.amount) })),
      topServices: rows(topServices).map((row) => ({ name: row.name, qty: num(row.qty), revenue: num(row.revenue) })),
      topDiscounts: rows(discountRows).map((row) => ({ name: row.customer_name, phone: row.customer_phone, amount: num(row.discount) })),
      daily: rows(daily).map((row) => ({ date: row.day, revenue: num(row.revenue), expenses: num(row.expenses) })),
    },
    appointments: {
      total: totalAppts,
      completed: num(completedAppts),
      completionRate: totalAppts ? Math.round((num(completedAppts) / totalAppts) * 100) : 0,
      byStatus: appts.map((row) => ({ key: row.key, count: num(row.count), amount: num(row.amount) })),
      byCustomerType: rows(apptType).map((row) => ({ key: row.key, count: num(row.count) })),
      byWeekday: rows(apptWeekday).map((row) => ({ key: row.day, count: num(row.count) })),
      byStaff: rows(apptStaff).map((row) => ({
        id: String(row.id), name: row.name, staffType: row.staff_type,
        appointments: num(row.appointments), revenue: num(row.revenue),
      })),
    },
    customers: {
      total: num(rows(customerTotals)[0].total),
      newInRange: num(rows(newCustomers)[0].total),
      repeatInRange: num(rows(repeatCustomers)[0].total),
      top: rows(topCustomers).map((row) => ({
        name: row.customer_name, phone: row.customer_phone,
        visits: num(row.visits), spend: num(row.spend),
      })),
    },
    expenses: {
      total: expensesTotal,
      byStatus: rows(expenseStatus).map((row) => ({ key: row.key, count: num(row.count), amount: num(row.amount) })),
      byCategory: rows(expenseCategory).map((row) => ({ key: row.key, count: num(row.count), amount: num(row.amount) })),
      byPaymentMethod: rows(expenseMethod).map((row) => ({ key: row.key, count: num(row.count), amount: num(row.amount) })),
      top: rows(topExpenses).map((row) => ({
        expenseNumber: row.expense_number, title: row.title, category: row.category,
        amount: num(row.amount), date: row.expense_date,
        status: row.status, paymentMethod: row.payment_method,
      })),
    },
    inventory: {
      products: num(inv.products),
      stockValue: num(inv.stock_value),
      lowStock: num(inv.low_stock),
      outOfStock: num(inv.out_of_stock),
      expiringInRange: num(inv.expiring_in_range),
      expiringSoon: num(inv.expiring_soon),
      byCategory: rows(categoryStock).map((row) => ({
        key: row.key, count: num(row.count), amount: num(row.amount),
      })),
      topValue: rows(topValueProducts).map((row) => ({
        name: row.name, sku: row.sku, quantity: num(row.quantity),
        unit: row.unit, unitCost: num(row.unit_cost), value: num(row.value),
      })),
      movements: (() => {
        const m = rows(movementCounts)[0];
        return { total: num(m.total), stockIn: num(m.stock_in), stockOut: num(m.stock_out) };
      })(),
    },
    staff: {
      activeStaff: num(rows(staffCount)[0].total),
      attendance: rows(attendanceRows).map((row) => ({ key: row.key, count: num(row.count) })),
      byStaff: rows(apptStaff).map((row) => ({
        id: String(row.id), name: row.name, staffType: row.staff_type,
        appointments: num(row.appointments), revenue: num(row.revenue),
      })),
    },
  });
}

module.exports = { get };