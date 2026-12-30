"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  CalendarCheck,
  Scissors as ScissorsIcon,
  IndianRupee as RupeeIcon,
  Users as UsersIcon2,
  BarChart3,
  Receipt,
  RefreshCw,
  Wallet,
  Zap,
} from "lucide-react";
import { apiFetch } from "@/lib/auth-client";
import { t } from "@/lib/i18n";
import { useLanguage } from "@/store/language";
import { SkeletonLoader } from "@/components/ui/skeleton";
import "../../styles/dashboard.css";

function CalendarPlus({ ...props }: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <line x1="12" y1="14" x2="12" y2="18" />
      <line x1="9" y1="17" x2="15" y2="17" />
    </svg>
  );
}

interface DashboardData {
  today: string;
  user: { fullName: string; salonName: string | null };
  stats: {
    todayRevenue: number; yesterdayRevenue: number; revenueChangePct: number;
    todayBills: number; todayAppointments: number; yesterdayAppointments: number;
    appointmentsChangePct: number; walkIns: number; servicesCompleted: number;
    todayExpenses: number; lowStock: number; outOfStock: number;
  };
  revenueTrend: Array<{ date: string; revenue: number; bills: number }>;
  todayAppointments: Array<{
    id: string; time: string; customerName: string; services: string;
    staffName: string; status: string; storedStatus: string; customerType: string;
  }>;
  recentBills: Array<{
    id: string; billNumber: string; customerName: string;
    amount: number; paymentMethod: string; createdAt: string;
  }>;
  // Optional: older backend builds do not return this block.
  sync?: Partial<{
    isOnline: boolean;
    isSaving: boolean;
    lastSaved: string | null;
    paymentChecking: boolean;
    unsavedChanges: boolean;
  }>;
}

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function trendClass(pct: number): string {
  return `dashboard-stat-trend ${pct >= 0 ? "positive" : "negative"}`;
}

function trendText(pct: number): string {
  return `${pct >= 0 ? "↑ +" : "↓ "}${pct}% vs yesterday`;
}

function statusPill(status: string): string {
  if (status === "completed") return "mint";
  if (status === "waiting") return "yellow";
  if (status === "confirmed") return "lavender";
  if (status === "cancelled" || status === "no-show") return "red";
  return "mint";
}

function paymentPill(method: string): string {
  if (method === "cash") return "mint";
  if (method === "card") return "blue";
  return "lavender";
}

/** Live salon dashboard — all stats, chart and tables from /api/v1/dashboard. */
function DashboardPage() {
  const router = useRouter();
  const { lang } = useLanguage();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<7 | 30>(7);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await apiFetch<DashboardData>("/api/v1/dashboard");
        if (active) { setData(result); setError(null); }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load dashboard.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  async function retryLoad() {
    setLoading(true);
    try {
      const result = await apiFetch<DashboardData>("/api/v1/dashboard");
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load dashboard.");
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <SkeletonLoader variant="dashboard" label="Loading dashboard" />;
  if (error || !data) {
    return (
      <div className="dashboard-page">
        <p className="dashboard-link">
          {error}{" "}
          <button type="button" onClick={() => void retryLoad()}><RefreshCw aria-hidden="true" /> Retry</button>
        </p>
      </div>
    );
  }

  const firstName = (data.user.fullName || "there").split(" ")[0];
  const sync = data.sync ?? {};
  const isOnline = sync.isOnline ?? true;
  const series = data.revenueTrend.slice(-range);
  const rangeTotal = series.reduce((sum, point) => sum + point.revenue, 0);
  const maxRevenue = Math.max(...series.map((point) => point.revenue), 1);

  // Build a responsive SVG sparkline from the real daily revenue series.
  const width = 540;
  const height = 100;
  const chartPoints = series.length
    ? series.map((point, index) => ({
        x: series.length === 1 ? width / 2 : 18 + (index / (series.length - 1)) * (width - 36),
        y: 77 - (point.revenue / maxRevenue) * 68,
        label: point.date.slice(5),
        value: point.revenue,
      }))
    : [];
  const linePath = chartPoints.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath = chartPoints.length
    ? `${linePath} L${chartPoints[chartPoints.length - 1].x.toFixed(1)} 77 L${chartPoints[0].x.toFixed(1)} 77 Z`
    : "";

  return (
    <div className="dashboard-page">
      <div className="dashboard-welcome">
        <h1>{greeting()}, {firstName}! 👋</h1>
        <p>Here&rsquo;s what&rsquo;s happening at {data.user.salonName || "your salon"} today.</p>
      </div>

      <div className="dashboard-sync-status">
        <div className="sync-indicator" role="status">
          <span className={isOnline ? 'sync-online' : 'sync-offline'}>{isOnline ? 'Online' : 'Offline'}</span>
          {sync.isSaving && <span className="sync-pulse">Saving…</span>}
          {sync.paymentChecking && <span className="sync-checking">Checking payment…</span>}
          {sync.unsavedChanges && <span className="sync-unsaved">Unsaved changes</span>}
          {sync.lastSaved && <span className="sync-saved">Last saved: {sync.lastSaved}</span>}
        </div>
      </div>

      <div className="dashboard-stats">
        <div className="dashboard-stat-card card">
          <div className="dashboard-tileicon"><RupeeIcon width={28} height={28} aria-hidden="true" /></div>
          <div>
            <div>Today&rsquo;s Revenue</div>
            <div className="dashboard-stat-value">{money(data.stats.todayRevenue)}</div>
            <b className={trendClass(data.stats.revenueChangePct)}>{trendText(data.stats.revenueChangePct)}</b>
          </div>
        </div>
        <div className="dashboard-stat-card card">
          <div className="dashboard-tileicon"><CalendarCheck width={28} height={28} aria-hidden="true" /></div>
          <div>
            <div>Total Appointments</div>
            <div className="dashboard-stat-value">{data.stats.todayAppointments}</div>
            <b className={trendClass(data.stats.appointmentsChangePct)}>{trendText(data.stats.appointmentsChangePct)}</b>
          </div>
        </div>
        <div className="dashboard-stat-card card">
          <div className="dashboard-tileicon"><UsersIcon2 width={28} height={28} aria-hidden="true" /></div>
          <div>
            <div>Walk-ins</div>
            <div className="dashboard-stat-value">{data.stats.walkIns}</div>
            <b className="dashboard-stat-trend">{data.stats.todayBills} bill{data.stats.todayBills === 1 ? "" : "s"} today</b>
          </div>
        </div>
        <div className="dashboard-stat-card card">
          <div className="dashboard-tileicon"><ScissorsIcon width={28} height={28} aria-hidden="true" /></div>
          <div>
            <div>Services Completed</div>
            <div className="dashboard-stat-value">{data.stats.servicesCompleted}</div>
            <b className="dashboard-stat-trend">
              {data.stats.todayExpenses > 0 ? `${money(data.stats.todayExpenses)} expenses today` : "No expenses today"}
            </b>
          </div>
        </div>
      </div>

      {(data.stats.lowStock > 0 || data.stats.outOfStock > 0) && (
        <button type="button" className="dashboard-card" style={{ width: "100%", textAlign: "left", cursor: "pointer", marginBottom: "1em" }} onClick={() => router.push("/inventory/products")}>
          <div className="dashboard-spread">
            <div className="dashboard-section-title">
              <Wallet width={20} height={20} aria-hidden="true" /> Inventory Alert
            </div>
            <span className="dashboard-pill yellow">{data.stats.lowStock} low · {data.stats.outOfStock} out of stock →</span>
          </div>
        </button>
      )}

      <section className="dashboard-card">
        <div className="dashboard-spread">
          <div className="dashboard-section-title"><BarChart3 width={20} height={20} aria-hidden="true" /> Revenue Trend</div>
          <select
            className="dashboard-outline-select"
            value={range}
            onChange={(event) => setRange(Number(event.target.value) as 7 | 30)}
            aria-label="Revenue trend range"
          >
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
          </select>
        </div>
        <div className="dashboard-value">{money(rangeTotal)}</div>
        <div style={{ height: 100, width: "100%" }}>
          {chartPoints.length ? (
            <svg viewBox={`0 0 ${width} ${height}`} width="100%" style={{ display: "block" }}>
              <defs>
                <linearGradient id="g" x2="0" y2="1">
                  <stop stopColor="#c47cf0" stopOpacity=".55" />
                  <stop offset="1" stopColor="#f4e7ff" stopOpacity=".15" />
                </linearGradient>
              </defs>
              <path d={areaPath} fill="url(#g)" />
              <path d={linePath} fill="none" stroke="#8800df" strokeWidth="2.4" />
              {chartPoints.map((point) => (
                <g key={point.label}>
                  <circle cx={point.x} cy={point.y} r={4} fill="white" stroke="#8800df" strokeWidth="2" />
                  {(series.length <= 7 || point.value > 0) && (
                    <text x={point.x} y="96" textAnchor="middle" fontSize="12" fill="#49415c">{point.label}</text>
                  )}
                </g>
              ))}
            </svg>
          ) : (
            <p className="dashboard-link" style={{ textAlign: "center", paddingTop: "2em" }}>No bills in the last {range} days yet.</p>
          )}
        </div>
      </section>

      <div className="dashboard-split">
        <section className="dashboard-card">
          <div className="dashboard-spread">
            <div className="dashboard-section-title">
              <CalendarDays width={20} height={20} aria-hidden="true" />
              Today&rsquo;s Appointments ({data.stats.todayAppointments})
            </div>
            <button className="dashboard-pill lavender" onClick={() => router.push("/appointments")}>
              ＋ Add Appointment
            </button>
          </div>
          <table className="dashboard-table">
            <tbody>
              {data.todayAppointments.length ? data.todayAppointments.map((apt) => (
                <tr key={apt.id}>
                  <td><span className="dashboard-time">{apt.time}</span></td>
                  <td><b>{apt.customerName}</b></td>
                  <td>{apt.services || "—"}</td>
                  <td>{apt.staffName}</td>
                  <td><span className={`dashboard-pill ${statusPill(apt.storedStatus)}`}>{apt.status}</span></td>
                </tr>
              )) : (
                <tr><td colSpan={5} className="dashboard-link" style={{ textAlign: "center", padding: "1.5em" }}>No appointments scheduled for today.</td></tr>
              )}
            </tbody>
          </table>
          <button className="dashboard-link" style={{ marginTop: "0.5em" }} onClick={() => router.push("/appointments")}>
            View All Appointments →
          </button>
        </section>

        <section className="dashboard-card">
          <div className="dashboard-spread">
            <div className="dashboard-section-title"><Receipt width={20} height={20} aria-hidden="true" /> Recent Bills</div>
            <button className="dashboard-link" onClick={() => router.push("/billing/all-bills")}>View All Bills →</button>
          </div>
          <table className="dashboard-table">
            <tbody>
              {data.recentBills.length ? data.recentBills.map((bill) => (
                <tr key={bill.id}>
                  <td>{bill.billNumber}</td>
                  <td><b>{bill.customerName}</b></td>
                  <td>{money(bill.amount)}</td>
                  <td><span className={`dashboard-pill ${paymentPill(bill.paymentMethod)}`}>{bill.paymentMethod}</span></td>
                  <td><span className="dashboard-time">{bill.createdAt.slice(11, 16)}</span></td>
                </tr>
              )) : (
                <tr><td colSpan={5} className="dashboard-link" style={{ textAlign: "center", padding: "1.5em" }}>No bills recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </section>
      </div>

      <div className="dashboard-quick-actions">
        <div className="dashboard-section-title"><Zap width={20} height={20} aria-hidden="true" /> Today&rsquo;s Actions</div>
        <div className="dashboard-quick">
          <button className="dashboard-quick-primary" onClick={() => router.push("/billing/new")}>
            <CalendarDays width={20} height={20} aria-hidden="true" /><span>{t("walkIn", lang)}<br /><span className="dashboard-hindi">{t("walkInHi", lang)}</span></span>
          </button>
          <button onClick={() => router.push("/appointments")}>
            <CalendarPlus width={20} height={20} aria-hidden="true" /><span>{t("book", lang)}<br /><span className="dashboard-hindi">{t("bookHi", lang)}</span></span>
          </button>
          <button onClick={() => router.push("/billing/new")}><Receipt width={20} height={20} aria-hidden="true" /><span>{t("bill", lang)}<br /><span className="dashboard-hindi">{t("billHi", lang)}</span></span></button>
          <button onClick={() => router.push("/dashboard")}><Wallet width={20} height={20} aria-hidden="true" /><span>{t("today", lang)}<br /><span className="dashboard-hindi">{t("todayHi", lang)}</span></span></button>
        </div>
        <p className="dashboard-hint">Start with Walk-in for a new customer, or Book for a scheduled appointment.</p>
      </div>
    </div>
  );
}

export default DashboardPage;