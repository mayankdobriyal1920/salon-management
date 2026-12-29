"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownToLine,
  BarChart3,
  Boxes,
  CalendarDays,
  CircleAlert,
  IndianRupee,
  Package,
  RefreshCw,
  TrendingUp,
  UserRound,
  UsersRound,
  Wallet,
} from "lucide-react";
import { apiFetch } from "@/lib/auth-client";
import "../../styles/reports.css";

type KeyRow = { key: string; count?: number; amount?: number };

interface ReportData {
  range: { from: string; to: string };
  overview: {
    revenue: number; billCount: number; avgBill: number; discount: number;
    expenses: number; netProfit: number; appointments: number;
    completedAppointments: number; completionRate: number; activeCustomers: number;
    lowStock: number; outOfStock: number; stockValue: number;
    daily: Array<{ date: string; revenue: number; expenses: number }>;
  };
  sales: {
    revenue: number; billCount: number; avgBill: number; discount: number;
    byPaymentMethod: KeyRow[];
    topServices: Array<{ name: string; qty: number; revenue: number }>;
    topDiscounts: Array<{ name: string | null; phone: string | null; amount: number }>;
    daily: Array<{ date: string; revenue: number; expenses: number }>;
  };
  appointments: {
    total: number; completed: number; completionRate: number;
    byStatus: KeyRow[]; byCustomerType: KeyRow[]; byWeekday: KeyRow[];
    byStaff: Array<{ id: string; name: string; staffType: string; appointments: number; revenue: number }>;
  };
  customers: {
    total: number; newInRange: number; repeatInRange: number;
    top: Array<{ name: string; phone: string; visits: number; spend: number }>;
  };
  expenses: {
    total: number; byStatus: KeyRow[]; byCategory: KeyRow[]; byPaymentMethod: KeyRow[];
    top: Array<{ expenseNumber: string; title: string; category: string; amount: number; date: string; status: string; paymentMethod: string }>;
  };
  inventory: {
    products: number; stockValue: number; lowStock: number; outOfStock: number;
    expiringInRange: number; expiringSoon: number;
    byCategory: KeyRow[];
    topValue: Array<{ name: string; sku: string; quantity: number; unit: string; unitCost: number; value: number }>;
    movements: { total: number; stockIn: number; stockOut: number };
  };
  staff: {
    activeStaff: number; attendance: KeyRow[];
    byStaff: Array<{ id: string; name: string; staffType: string; appointments: number; revenue: number }>;
  };
}

type Tab = "overview" | "sales" | "appointments" | "customers" | "expenses" | "inventory" | "staff";

const TABS: Array<{ key: Tab; label: string; icon: typeof BarChart3 }> = [
  { key: "overview", label: "Overview", icon: BarChart3 },
  { key: "sales", label: "Sales", icon: TrendingUp },
  { key: "appointments", label: "Appointments", icon: CalendarDays },
  { key: "customers", label: "Customers", icon: UsersRound },
  { key: "expenses", label: "Expenses", icon: Wallet },
  { key: "inventory", label: "Inventory", icon: Boxes },
  { key: "staff", label: "Staff", icon: UserRound },
];

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function dayOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function monthBounds(offset: number): { from: string; to: string } {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const last = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { from: fmt(first), to: fmt(last) };
}

const PRESETS = [
  { label: "7 days", from: () => dayOffset(-6), to: () => dayOffset(0) },
  { label: "30 days", from: () => dayOffset(-29), to: () => dayOffset(0) },
  { label: "This month", from: () => monthBounds(0).from, to: () => monthBounds(0).to },
  { label: "Last month", from: () => monthBounds(-1).from, to: () => monthBounds(-1).to },
  { label: "All time", from: () => "2020-01-01", to: () => dayOffset(0) },
];

function Panel({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rp-panel">
      <header className="rp-panel-head"><h2>{title}</h2>{hint && <small>{hint}</small>}</header>
      <div className="rp-panel-body">{children}</div>
    </section>
  );
}

function Kpi({ label, value, icon, tone = "" }: { label: string; value: string; icon: ReactNode; tone?: string }) {
  return (
    <div className="rp-kpi">
      <span className={`rp-kpi-icon ${tone}`}>{icon}</span>
      <div><span>{label}</span><strong>{value}</strong></div>
    </div>
  );
}

function BarList({
  items, labelKey = "key", valueKey = "amount", format = money, tone = "", empty = "No data for this period.",
}: {
  items: Array<Record<string, unknown>>;
  labelKey?: string;
  valueKey?: string;
  format?: (value: number) => string;
  tone?: string;
  empty?: string;
}) {
  if (!items.length) return <p className="rp-empty">{empty}</p>;
  const max = Math.max(...items.map((item) => Number(item[valueKey]) || 0), 1);
  return (
    <div className="rp-bars">
      {items.map((item, index) => {
        const value = Number(item[valueKey]) || 0;
        return (
          <div className="rp-bar-row" key={`${String(item[labelKey])}-${index}`}>
            <div className="rp-bar-label">
              <span>{String(item[labelKey] ?? "Unknown")}</span>
              <strong>{format(value)}</strong>
            </div>
            <div className="rp-bar-track">
              <div className={`rp-bar-fill ${tone}`} style={{ width: `${Math.max(2, (value / max) * 100)}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TrendChart({ daily }: { daily: Array<{ date: string; revenue: number; expenses: number }> }) {
  if (!daily.length) return <p className="rp-empty">No revenue or expenses in this period.</p>;
  // Group into up to 14 buckets for a readable chart.
  const bucketSize = Math.max(1, Math.ceil(daily.length / 14));
  const buckets: Array<{ date: string; revenue: number; expenses: number }> = [];
  for (let i = 0; i < daily.length; i += bucketSize) {
    const slice = daily.slice(i, i + bucketSize);
    buckets.push({
      date: slice[0].date.slice(5),
      revenue: slice.reduce((s, d) => s + d.revenue, 0),
      expenses: slice.reduce((s, d) => s + d.expenses, 0),
    });
  }
  const max = Math.max(...buckets.flatMap((b) => [b.revenue, b.expenses]), 1);
  return (
    <>
      <div className="rp-legend"><span><i className="rev" />Revenue</span><span><i className="exp" />Expenses</span></div>
      <div className="rp-trend">
        {buckets.map((bucket, index) => (
          <div className="rp-trend-col" key={index} title={`${bucket.date}: ${money(bucket.revenue)} revenue, ${money(bucket.expenses)} expenses`}>
            <div className="rp-trend-pair">
              <div className="rp-trend-bar" style={{ height: `${Math.max(2, (bucket.revenue / max) * 100)}%` }} />
              <div className="rp-trend-bar expense" style={{ height: `${Math.max(2, (bucket.expenses / max) * 100)}%` }} />
            </div>
            <span className="rp-trend-label">{bucket.date}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function ReportsPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [from, setFrom] = useState(() => dayOffset(-29));
  const [to, setTo] = useState(() => dayOffset(0));
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3200);
  }

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  useEffect(() => {
    let active = true;
    async function loadRange() {
      try {
        const result = await apiFetch<ReportData>(
          `/api/v1/reports?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        );
        if (active) { setData(result); setError(null); }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load reports.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadRange();
    return () => { active = false; };
  }, [from, to]);

  async function retryLoad() {
    setLoading(true);
    try {
      const result = await apiFetch<ReportData>(
        `/api/v1/reports?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      );
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load reports.");
    } finally {
      setLoading(false);
    }
  }

  function applyPreset(preset: (typeof PRESETS)[number]) {
    setLoading(true);
    setFrom(preset.from());
    setTo(preset.to());
  }

  function exportCsv() {
    if (!data) return;
    const section = data[tab];
    const rows: Array<Array<unknown>> = [["Metric", "Value"]];
    if ("daily" in section && Array.isArray(section.daily)) {
      rows.push(["Date", "Revenue", "Expenses"]);
      for (const row of section.daily) rows.push([row.date, row.revenue, row.expenses]);
    }
    const flat = Object.entries(section).filter(([, value]) =>
      typeof value === "number" || typeof value === "string" || typeof value === "boolean",
    );
    for (const [key, value] of flat) rows.push([key, value]);
    const csv = rows.map((row) => row.map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `salondesk-${tab}-report-${from}-to-${to}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast(`${TABS.find((t) => t.key === tab)?.label} report exported.`);
  }

  const activePreset = useMemo(
    () => PRESETS.find((p) => p.from() === from && p.to() === to)?.label ?? "",
    [from, to],
  );

  return (
    <div className="rp-page">
      <section className="rp-intro">
        <div>
          <h1>Reports &amp; Analytics</h1>
          <p>Live insights from your sales, appointments, customers, expenses, inventory and staff.</p>
        </div>
        <div className="rp-intro-actions">
          {PRESETS.map((preset) => (
            <button type="button" key={preset.label} className={activePreset === preset.label ? "active" : ""} onClick={() => applyPreset(preset)}>
              {preset.label}
            </button>
          ))}
          <label className="rp-date-range">
            <CalendarDays aria-hidden="true" />
            <input type="date" aria-label="From date" value={from} onChange={(event) => setFrom(event.target.value)} />
            <span>–</span>
            <input type="date" aria-label="To date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
          </label>
          <button type="button" className="primary" onClick={exportCsv} disabled={!data}>
            <ArrowDownToLine aria-hidden="true" /> Export
          </button>
        </div>
      </section>

      <nav className="rp-tabs" aria-label="Report sections">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button type="button" key={key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>
            <Icon aria-hidden="true" /> {label}
          </button>
        ))}
      </nav>

      {loading ? (
        <SkeletonLoader variant="dashboard" label="Loading reports" />
      ) : error || !data ? (
        <p className="rp-nothing">
          {error}{" "}
          <button type="button" onClick={() => void retryLoad()}><RefreshCw aria-hidden="true" /> Retry</button>
        </p>
      ) : (
        <>
          {tab === "overview" && (
            <>
              <div className="rp-kpis">
                <Kpi label="Total Revenue" value={money(data.overview.revenue)} icon={<IndianRupee />} tone="green" />
                <Kpi label="Total Expenses" value={money(data.overview.expenses)} icon={<Wallet />} tone="red" />
                <Kpi label="Net Profit" value={money(data.overview.netProfit)} icon={<TrendingUp />} tone="purple" />
                <Kpi label="Appointments" value={String(data.overview.appointments)} icon={<CalendarDays />} tone="orange" />
              </div>
              <div className="rp-grid rp-grid-3">
                <Panel title="Revenue vs Expenses" hint={`${data.range.from} → ${data.range.to}`}><TrendChart daily={data.overview.daily} /></Panel>
                <Panel title="Quick Health">
                  <BarList
                    items={[
                      { key: "Bills", value: data.overview.billCount },
                      { key: "Completed appts", value: data.overview.completedAppointments },
                      { key: "Active customers", value: data.overview.activeCustomers },
                      { key: "Low stock items", value: data.overview.lowStock },
                      { key: "Out of stock", value: data.overview.outOfStock },
                    ] as unknown as Array<Record<string, unknown>>}
                    valueKey="value" format={(v) => String(v)}
                  />
                </Panel>
              </div>
              <div className="rp-grid">
                <Panel title="Top Services" hint="By revenue">
                  <BarList items={data.sales.topServices.map((s) => ({ key: s.name, amount: s.revenue }))} />
                </Panel>
                <Panel title="Expenses by Category">
                  <BarList items={data.expenses.byCategory as unknown as Array<Record<string, unknown>>} tone="orange" />
                </Panel>
              </div>
            </>
          )}

          {tab === "sales" && (
            <>
              <div className="rp-kpis">
                <Kpi label="Sales Revenue" value={money(data.sales.revenue)} icon={<IndianRupee />} tone="green" />
                <Kpi label="Bills" value={String(data.sales.billCount)} icon={<BarChart3 />} />
                <Kpi label="Average Bill" value={money(data.sales.avgBill)} icon={<TrendingUp />} tone="purple" />
                <Kpi label="Discounts Given" value={money(data.sales.discount)} icon={<CircleAlert />} tone="orange" />
              </div>
              <div className="rp-grid rp-grid-3">
                <Panel title="Daily Sales Trend"><TrendChart daily={data.sales.daily} /></Panel>
                <Panel title="By Payment Method">
                  <BarList items={data.sales.byPaymentMethod as unknown as Array<Record<string, unknown>>} tone="green" />
                </Panel>
              </div>
              <div className="rp-grid">
                <Panel title="Top Services" hint="Revenue & quantity">
                  <div className="rp-table-wrap"><table className="rp-table">
                    <thead><tr><th>Service</th><th>Qty</th><th>Revenue</th></tr></thead>
                    <tbody>{data.sales.topServices.length ? data.sales.topServices.map((s, i) => (
                      <tr key={i}><td><strong>{s.name}</strong></td><td>{s.qty}</td><td>{money(s.revenue)}</td></tr>
                    )) : <tr><td colSpan={3} className="rp-empty">No service sales yet.</td></tr>}</tbody>
                  </table></div>
                </Panel>
                <Panel title="Biggest Discounts">
                  <div className="rp-table-wrap"><table className="rp-table">
                    <thead><tr><th>Customer</th><th>Phone</th><th>Discount</th></tr></thead>
                    <tbody>{data.sales.topDiscounts.length ? data.sales.topDiscounts.map((d, i) => (
                      <tr key={i}><td><strong>{d.name ?? "Walk-in"}</strong></td><td>{d.phone ?? "—"}</td><td>{money(d.amount)}</td></tr>
                    )) : <tr><td colSpan={3} className="rp-empty">No discounts in this period.</td></tr>}</tbody>
                  </table></div>
                </Panel>
              </div>
            </>
          )}

          {tab === "appointments" && (
            <>
              <div className="rp-kpis">
                <Kpi label="Total Appointments" value={String(data.appointments.total)} icon={<CalendarDays />} />
                <Kpi label="Completed" value={String(data.appointments.completed)} icon={<BarChart3 />} tone="green" />
                <Kpi label="Completion Rate" value={`${data.appointments.completionRate}%`} icon={<TrendingUp />} tone="purple" />
                <Kpi label="Staff With Bookings" value={String(data.appointments.byStaff.filter((s) => s.appointments > 0).length)} icon={<UsersRound />} tone="orange" />
              </div>
              <div className="rp-grid">
                <Panel title="By Status">
                  <BarList items={data.appointments.byStatus.map((s) => ({ key: s.key, amount: s.count ?? 0 }))} valueKey="amount" format={(v) => String(v)} />
                </Panel>
                <Panel title="By Customer Type">
                  <BarList items={data.appointments.byCustomerType.map((s) => ({ key: s.key, amount: s.count ?? 0 }))} valueKey="amount" format={(v) => String(v)} tone="green" />
                </Panel>
              </div>
              <div className="rp-grid">
                <Panel title="Appointments by Weekday">
                  <BarList items={data.appointments.byWeekday.map((s) => ({ key: s.key, amount: s.count ?? 0 }))} valueKey="amount" format={(v) => String(v)} tone="orange" />
                </Panel>
                <Panel title="By Staff">
                  <div className="rp-table-wrap"><table className="rp-table">
                    <thead><tr><th>Staff</th><th>Appointments</th><th>Revenue</th></tr></thead>
                    <tbody>{data.appointments.byStaff.length ? data.appointments.byStaff.map((s) => (
                      <tr key={s.id}><td><strong>{s.name}</strong><small>{s.staffType}</small></td><td>{s.appointments}</td><td>{money(s.revenue)}</td></tr>
                    )) : <tr><td colSpan={3} className="rp-empty">No active staff.</td></tr>}</tbody>
                  </table></div>
                </Panel>
              </div>
            </>
          )}

          {tab === "customers" && (
            <>
              <div className="rp-kpis">
                <Kpi label="Total Customers" value={String(data.customers.total)} icon={<UsersRound />} tone="purple" />
                <Kpi label="New In Range" value={String(data.customers.newInRange)} icon={<UserRound />} tone="green" />
                <Kpi label="Repeat Customers" value={String(data.customers.repeatInRange)} icon={<TrendingUp />} tone="orange" />
                <Kpi label="Billed Customers" value={String(data.customers.top.length)} icon={<IndianRupee />} />
              </div>
              <Panel title="Top Customers" hint="By spend in selected period">
                <div className="rp-table-wrap"><table className="rp-table">
                  <thead><tr><th>Customer</th><th>Phone</th><th>Visits</th><th>Spend</th></tr></thead>
                  <tbody>{data.customers.top.length ? data.customers.top.map((c, i) => (
                    <tr key={i}><td><strong>{c.name}</strong></td><td>{c.phone}</td><td>{c.visits}</td><td>{money(c.spend)}</td></tr>
                  )) : <tr><td colSpan={4} className="rp-empty">No customer billing data yet.</td></tr>}</tbody>
                </table></div>
              </Panel>
            </>
          )}

          {tab === "expenses" && (
            <>
              <div className="rp-kpis">
                <Kpi label="Total Expenses" value={money(data.expenses.total)} icon={<Wallet />} tone="red" />
                <Kpi label="Categories" value={String(data.expenses.byCategory.length)} icon={<BarChart3 />} tone="purple" />
                <Kpi label="Paid" value={money(data.expenses.byStatus.find((s) => s.key === "paid")?.amount ?? 0)} icon={<IndianRupee />} tone="green" />
                <Kpi label="Pending / Overdue" value={money((data.expenses.byStatus.find((s) => s.key === "pending")?.amount ?? 0) + (data.expenses.byStatus.find((s) => s.key === "overdue")?.amount ?? 0))} icon={<CircleAlert />} tone="orange" />
              </div>
              <div className="rp-grid">
                <Panel title="By Category"><BarList items={data.expenses.byCategory as unknown as Array<Record<string, unknown>>} tone="orange" /></Panel>
                <Panel title="By Payment Method"><BarList items={data.expenses.byPaymentMethod as unknown as Array<Record<string, unknown>>} tone="red" /></Panel>
              </div>
              <Panel title="Largest Expenses">
                <div className="rp-table-wrap"><table className="rp-table">
                  <thead><tr><th>Expense</th><th>Category</th><th>Date</th><th>Status</th><th>Amount</th></tr></thead>
                  <tbody>{data.expenses.top.length ? data.expenses.top.map((e) => (
                    <tr key={e.expenseNumber}>
                      <td><strong>{e.title}</strong><small>{e.expenseNumber}</small></td>
                      <td>{e.category}</td><td>{e.date}</td>
                      <td><span className="rp-pill">{e.status}</span></td><td>{money(e.amount)}</td>
                    </tr>
                  )) : <tr><td colSpan={5} className="rp-empty">No expenses in this period.</td></tr>}</tbody>
                </table></div>
              </Panel>
            </>
          )}

          {tab === "inventory" && (
            <>
              <div className="rp-kpis">
                <Kpi label="Stock Value" value={money(data.inventory.stockValue)} icon={<IndianRupee />} tone="green" />
                <Kpi label="Products" value={String(data.inventory.products)} icon={<Package />} tone="purple" />
                <Kpi label="Low / Out of Stock" value={`${data.inventory.lowStock} / ${data.inventory.outOfStock}`} icon={<CircleAlert />} tone="orange" />
                <Kpi label="Expiring Soon (30d)" value={String(data.inventory.expiringSoon)} icon={<CalendarDays />} tone="red" />
              </div>
              <div className="rp-grid">
                <Panel title="Stock Value by Category"><BarList items={data.inventory.byCategory as unknown as Array<Record<string, unknown>>} tone="green" /></Panel>
                <Panel title="Stock Movement" hint={`${data.inventory.movements.total} recorded in range`}>
                  <BarList
                    items={[
                      { key: "Stock In", amount: data.inventory.movements.stockIn },
                      { key: "Stock Out", amount: Math.abs(data.inventory.movements.stockOut) },
                      { key: "Expiring in range", amount: data.inventory.expiringInRange },
                    ]}
                    format={(v) => String(v)} tone="purple"
                  />
                </Panel>
              </div>
              <Panel title="Highest Value Products">
                <div className="rp-table-wrap"><table className="rp-table">
                  <thead><tr><th>Product</th><th>SKU</th><th>Stock</th><th>Unit Cost</th><th>Value</th></tr></thead>
                  <tbody>{data.inventory.topValue.length ? data.inventory.topValue.map((p) => (
                    <tr key={p.sku}><td><strong>{p.name}</strong></td><td>{p.sku}</td><td>{p.quantity} {p.unit}</td><td>{money(p.unitCost)}</td><td>{money(p.value)}</td></tr>
                  )) : <tr><td colSpan={5} className="rp-empty">No inventory products yet.</td></tr>}</tbody>
                </table></div>
              </Panel>
            </>
          )}

          {tab === "staff" && (
            <>
              <div className="rp-kpis">
                <Kpi label="Active Staff" value={String(data.staff.activeStaff)} icon={<UsersRound />} tone="purple" />
                <Kpi label="Present Days" value={String(data.staff.attendance.find((a) => a.key === "present")?.count ?? 0)} icon={<BarChart3 />} tone="green" />
                <Kpi label="Late Days" value={String(data.staff.attendance.find((a) => a.key === "late")?.count ?? 0)} icon={<CircleAlert />} tone="orange" />
                <Kpi label="Absent / Leave" value={String((data.staff.attendance.find((a) => a.key === "absent")?.count ?? 0) + (data.staff.attendance.find((a) => a.key === "leave")?.count ?? 0))} icon={<CalendarDays />} tone="red" />
              </div>
              <div className="rp-grid">
                <Panel title="Attendance Breakdown">
                  <BarList
                    items={data.staff.attendance.map((a) => ({ key: a.key, amount: a.count ?? 0 }))}
                    format={(v) => String(v)} tone="green"
                  />
                </Panel>
                <Panel title="Appointments by Staff">
                  <BarList
                    items={data.staff.byStaff.map((s) => ({ key: s.name, amount: s.appointments }))}
                    format={(v) => String(v)} tone="purple"
                  />
                </Panel>
              </div>
              <Panel title="Staff Performance">
                <div className="rp-table-wrap"><table className="rp-table">
                  <thead><tr><th>Staff</th><th>Role</th><th>Appointments</th><th>Revenue</th></tr></thead>
                  <tbody>{data.staff.byStaff.length ? data.staff.byStaff.map((s) => (
                    <tr key={s.id}><td><strong>{s.name}</strong></td><td>{s.staffType}</td><td>{s.appointments}</td><td>{money(s.revenue)}</td></tr>
                  )) : <tr><td colSpan={4} className="rp-empty">No active staff.</td></tr>}</tbody>
                </table></div>
              </Panel>
            </>
          )}
        </>
      )}
      {toast && <div className="rp-toast" role="status">{toast}</div>}
    </div>
  );
}

export default ReportsPage;