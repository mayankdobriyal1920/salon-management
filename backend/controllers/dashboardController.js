const { query } = require('../db/pool');

// Main dashboard — today's live snapshot plus a 30-day revenue series.
// All queries are tenant-scoped to the salon from the JWT.

const num = (value) => Number(value ?? 0);
const rows = (result) => result.rows;

function dayOffset(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function changePct(current, previous) {
  if (!previous) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}

const hhmm = (value) => (typeof value === 'string' ? value.slice(0, 5) : '');

/** GET /api/v1/dashboard */
async function get(req, res) {
  const salon = req.user.salon_id;
  const today = dayOffset(0);
  const yesterday = dayOffset(-1);
  const thirtyDaysAgo = dayOffset(-29);

  const [
    todayBills, yesterdayBills, todayAppts, yesterdayAppts,
    todayExpenses, trend, appointments, billList, stockAlerts,
  ] = await Promise.all([
    query(
      `SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS revenue
         FROM bills WHERE salon_id = $1 AND bill_date = $2`,
      [salon, today],
    ),
    query(
      `SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS revenue
         FROM bills WHERE salon_id = $1 AND bill_date = $2`,
      [salon, yesterday],
    ),
    query(
      `SELECT COUNT(*) AS total,
              COUNT(*) FILTER (WHERE status = 'completed') AS completed,
              COUNT(*) FILTER (WHERE customer_id IS NULL OR status = 'waiting') AS walk_ins
         FROM appointments WHERE salon_id = $1 AND appointment_date = $2`,
      [salon, today],
    ),
    query(
      `SELECT COUNT(*) AS total FROM appointments
        WHERE salon_id = $1 AND appointment_date = $2`,
      [salon, yesterday],
    ),
    query(
      `SELECT COALESCE(SUM(amount), 0) AS total FROM expenses
        WHERE salon_id = $1 AND expense_date = $2`,
      [salon, today],
    ),
    query(
      `SELECT bill_date AS day, COALESCE(SUM(total), 0) AS revenue, COUNT(*) AS bills
         FROM bills WHERE salon_id = $1 AND bill_date BETWEEN $2 AND $3
        GROUP BY bill_date ORDER BY bill_date`,
      [salon, thirtyDaysAgo, today],
    ),
    query(
      `SELECT a.id, to_char(a.start_time, 'HH24:MI') AS time, a.status,
              a.customer_type, COALESCE(u.name, 'Walk-in') AS customer_name,
              st.name AS staff_name,
              COALESCE(
                (SELECT string_agg(aps.service_name, ', ' ORDER BY aps.id)
                   FROM appointment_services aps WHERE aps.appointment_id = a.id),
                ''
              ) AS services
         FROM appointments a
         LEFT JOIN app_users u ON u.id = a.customer_id
         LEFT JOIN staff st ON st.id = a.staff_id
        WHERE a.salon_id = $1 AND a.appointment_date = $2
        ORDER BY a.start_time, a.id`,
      [salon, today],
    ),
    query(
      `SELECT id, COALESCE(customer_name, 'Walk-in') AS customer_name,
              total, payment_method, created_at
         FROM bills WHERE salon_id = $1
        ORDER BY created_at DESC, id DESC LIMIT 6`,
      [salon],
    ),
    query(
      `SELECT COUNT(*) FILTER (WHERE quantity = 0) AS out_of_stock,
              COUNT(*) FILTER (WHERE quantity > 0 AND quantity < reorder_level) AS low_stock
         FROM inventory_products WHERE salon_id = $1`,
      [salon],
    ),
  ]);

  const tb = rows(todayBills)[0];
  const yb = rows(yesterdayBills)[0];
  const ta = rows(todayAppts)[0];
  const ya = rows(yesterdayAppts)[0];
  const te = rows(todayExpenses)[0];
  const sa = rows(stockAlerts)[0];

  const statusLabel = {
    confirmed: 'Confirmed', waiting: 'Waiting', completed: 'Completed',
    cancelled: 'Cancelled', 'no-show': 'No-show',
  };

  res.json({
    today,
    user: {
      fullName: req.user.full_name,
      salonName: req.user.salon_name,
    },
    stats: {
      todayRevenue: num(tb.revenue),
      yesterdayRevenue: num(yb.revenue),
      revenueChangePct: changePct(num(tb.revenue), num(yb.revenue)),
      todayBills: num(tb.count),
      todayAppointments: num(ta.total),
      yesterdayAppointments: num(ya.total),
      appointmentsChangePct: changePct(num(ta.total), num(ya.total)),
      walkIns: num(ta.walk_ins),
      servicesCompleted: num(ta.completed),
      todayExpenses: num(te.total),
      lowStock: num(sa.low_stock),
      outOfStock: num(sa.out_of_stock),
      sync: {
        isOnline: true,  // set by client-side navigator.onLine check
        lastSaved: new Date().toISOString(),  // timestamp from server
        paymentChecking: false,
      },
    },
    revenueTrend: rows(trend).map((r) => ({
      date: r.day, revenue: num(r.revenue), bills: num(r.bills),
    })),
    todayAppointments: rows(appointments).map((a) => ({
      id: String(a.id),
      time: hhmm(a.time),
      customerName: a.customer_name,
      services: a.services,
      staffName: a.staff_name ?? 'Unassigned',
      status: statusLabel[a.status] || a.status,
      storedStatus: a.status,
      customerType: a.customer_type,
    })),
    recentBills: rows(billList).map((b) => ({
      id: String(b.id),
      billNumber: `SD-${String(1000 + num(b.id)).padStart(4, '0')}`,
      customerName: b.customer_name,
      amount: num(b.total),
      paymentMethod: b.payment_method,
      createdAt: b.created_at instanceof Date ? b.created_at.toISOString() : String(b.created_at ?? ''),
    })),
  });
}

module.exports = { get };