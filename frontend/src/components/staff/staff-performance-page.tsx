"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";
/* eslint-disable @next/next/no-img-element -- staff photos come from R2 */

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowUpDown,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Search,
  Star,
  TrendingUp,
  X,
} from "lucide-react";
import { StaffPageHeader } from "./staff-subnav";
import { apiFetch } from "@/lib/auth-client";
import { avatarColor } from "@/lib/avatarColor";
import type { ApiStaff } from "@/lib/staff";
import "../../styles/staff-performance.css";

interface PerformanceRecord {
  staffId: string;
  period: string;
  revenue: number;
  services: number;
  packages: number;
  score: number;
  target: number;
  rating: number;
}

interface Category {
  label: string;
  share: number;
  color: string;
}

interface TrendPoint {
  label: string;
  revenue: number;
  services: number;
}

interface PerformanceData {
  period: string;
  categorySplit: Category[];
  trend: TrendPoint[];
  records: PerformanceRecord[];
}

const TABS = ["Staff Performance", "Service-wise Performance"] as const;
type Tab = (typeof TABS)[number];
const ROWS_OPTIONS = [5, 10, 18];
const COLOR_VAR: Record<string, string> = {
  violet: "var(--primary-strong)",
  blue: "var(--info)",
  green: "var(--success)",
  amber: "var(--warning)",
  pink: "var(--error)",
};

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

/** Build the two SVG polylines + area from real trend points. */
function trendChart(points: TrendPoint[]) {
  if (points.length === 0) return null;
  const width = 460;
  const top = 18;
  const bottom = 170;
  const maxRevenue = Math.max(...points.map((point) => point.revenue), 1);
  const maxServices = Math.max(...points.map((point) => point.services), 1);
  const x = (index: number) => 42 + (index * (width - 42)) / Math.max(1, points.length - 1);
  const yRevenue = (value: number) => bottom - (value / maxRevenue) * (bottom - top);
  const yServices = (value: number) => bottom - (value / maxServices) * (bottom - top);
  const revenuePoints = points.map((point, index) => `${x(index)},${yRevenue(point.revenue)}`).join(" ");
  const servicesPoints = points.map((point, index) => `${x(index)},${yServices(point.services)}`).join(" ");
  return {
    revenuePoints,
    servicesPoints,
    area: `M${x(0)},${bottom} L${revenuePoints.replace(/ /g, " L")} L${x(points.length - 1)},${bottom} Z`,
    maxRevenue,
  };
}

function StaffPerformancePage() {
  const [staff, setStaff] = useState<ApiStaff[]>([]);
  const [data, setData] = useState<PerformanceData>({
    period: new Date().toISOString().slice(0, 7),
    categorySplit: [], trend: [], records: [],
  });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("Staff Performance");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"name" | "revenue" | "services" | "packages" | null>(null);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [editFor, setEditFor] = useState<ApiStaff | null>(null);
  const [editValues, setEditValues] = useState({ revenue: "0", services: "0", packages: "0", score: "0", target: "0", rating: "0" });
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef<HTMLFormElement>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  // Named function + direct call (inline `void (async …)()` gets dropped from
  // the client bundle by the bundler).
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [staffRes, perfRes] = await Promise.all([
          apiFetch<{ staff: ApiStaff[] }>("/api/v1/staff"),
          apiFetch<PerformanceData>("/api/v1/performance"),
        ]);
        if (active) {
          setStaff(staffRes.staff);
          setData(perfRes);
        }
      } catch (err) {
        if (active) showToast(err instanceof Error ? err.message : "Could not load performance data.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  // Escape closes the edit popup; focus is trapped inside while it's open.
  useEffect(() => {
    if (!editFor) return;
    const restore = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLElement>("input")?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); setEditFor(null); return; }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled])"),
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      restore?.focus?.();
    };
  }, [editFor]);

  const recordMap = useMemo(() => {
    const map = new Map<string, PerformanceRecord>();
    for (const entry of data.records) map.set(entry.staffId, entry);
    return map;
  }, [data.records]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = staff.filter((member) => !q || member.name.toLowerCase().includes(q));
    if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "revenue") list.sort((a, b) => (recordMap.get(b.id)?.revenue ?? 0) - (recordMap.get(a.id)?.revenue ?? 0));
    if (sort === "services") list.sort((a, b) => (recordMap.get(b.id)?.services ?? 0) - (recordMap.get(a.id)?.services ?? 0));
    if (sort === "packages") list.sort((a, b) => (recordMap.get(b.id)?.packages ?? 0) - (recordMap.get(a.id)?.packages ?? 0));
    return list;
  }, [staff, query, sort, recordMap]);

  const totals = useMemo(() => data.records.reduce((sum, entry) => ({
    revenue: sum.revenue + entry.revenue,
    services: sum.services + entry.services,
    packages: sum.packages + entry.packages,
    score: sum.score + entry.score,
  }), { revenue: 0, services: 0, packages: 0, score: 0 }), [data.records]);

  const top = useMemo(
    () => [...data.records].sort((a, b) => b.revenue - a.revenue).slice(0, 3),
    [data.records],
  );
  const chart = useMemo(() => trendChart(data.trend), [data.trend]);
  const totalPages = Math.max(1, Math.ceil(rows.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = rows.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  function donutGradient(): string {
    if (data.categorySplit.length === 0) return "var(--surface-muted)";
    let start = 0;
    const parts = data.categorySplit.map((item) => {
      const end = start + item.share;
      const part = `${COLOR_VAR[item.color] ?? "var(--primary-strong)"} ${start}% ${end}%`;
      start = end;
      return part;
    });
    return `conic-gradient(${parts.join(", ")})`;
  }

  function openEdit(member: ApiStaff) {
    const entry = recordMap.get(member.id);
    setEditFor(member);
    setEditValues({
      revenue: String(entry?.revenue ?? 0),
      services: String(entry?.services ?? 0),
      packages: String(entry?.packages ?? 0),
      score: String(entry?.score ?? 0),
      target: String(entry?.target ?? 0),
      rating: String(entry?.rating ?? 0),
    });
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editFor || saving) return;
    setSaving(true);
    try {
      const result = await apiFetch<{ records: PerformanceRecord[] }>(
        `/api/v1/performance/records/${editFor.id}`,
        { method: "PATCH", body: JSON.stringify({ period: data.period, ...editValues }) },
      );
      setData((prev) => ({ ...prev, records: result.records }));
      setEditFor(null);
      showToast(`${editFor.name}'s performance updated.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update performance.");
    } finally {
      setSaving(false);
    }
  }

  function exportRows() {
    const csv = ["Staff,Total Revenue,Services,Packages,Avg Ticket,Performance Score,Target,Achievement,Rating", ...rows.map((member) => {
      const entry = recordMap.get(member.id);
      const revenue = entry?.revenue ?? 0;
      const services = entry?.services ?? 0;
      const target = entry?.target ?? 0;
      return [member.name, revenue, services, entry?.packages ?? 0,
        services ? Math.round(revenue / services) : 0, `${entry?.score ?? 0}/100`, target,
        `${target ? Math.round((revenue / target) * 100) : 0}%`, entry?.rating ?? 0].join(",");
    })].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `staff-performance-${data.period}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Performance report exported.");
  }

  function toggleSort(field: NonNullable<typeof sort>) {
    setSort(sort === field ? null : field);
  }

  return (
    <div className="staff-page">
      <StaffPageHeader actions={[{ label: "Export", icon: Download, onClick: exportRows }]} />

      <div className="spf-head">
        <div>
          <h2>Staff Performance</h2>
          <p>Track staff productivity, sales, services and overall performance.</p>
        </div>
        <div className="spf-head-controls">
          <label className="spf-date"><CalendarDays aria-hidden="true" /> {data.period}</label>
        </div>
      </div>

      <div className="spf-metrics">
        {[
          { label: "Total Revenue", value: money(totals.revenue), icon: TrendingUp, tone: "violet" },
          { label: "Total Services", value: totals.services.toLocaleString("en-IN"), icon: Star, tone: "green" },
          { label: "Total Packages Sold", value: String(totals.packages), icon: CalendarDays, tone: "blue" },
          { label: "Avg. Performance Score", value: `${(totals.score / Math.max(1, data.records.length)).toFixed(1)} / 100`, icon: Star, tone: "amber" },
        ].map(({ label, value, icon: Icon, tone }) => (
          <div className={`spf-metric ${tone}`} key={label}>
            <span className="spf-metric-icon"><Icon aria-hidden="true" /></span>
            <span className="spf-metric-label">{label}<strong>{value}</strong></span>
          </div>
        ))}
      </div>

      <div className="spf-charts">
        <section className="spf-card">
          <header><h3>Performance Trend</h3><div className="spf-legend"><span className="revenue">Revenue</span><span className="services">Services</span></div></header>
          <div className="spf-chart">
            {chart ? (
              <svg viewBox="0 0 460 190" role="img" aria-label="Revenue and services performance trend" preserveAspectRatio="none">
                {[0, 1, 2, 3, 4].map((index) => {
                  const y = 18 + index * 38;
                  return <g key={index}><line x1="42" x2="456" y1={y} y2={y} className="spf-grid" /><text x="0" y={y + 4} className="spf-axis">{money(Math.round((chart.maxRevenue * (4 - index)) / 4)).replace(/[₹,]/g, "")}</text></g>;
                })}
                <path className="spf-area" d={chart.area} />
                <polyline className="spf-line revenue" points={chart.revenuePoints} />
                <polyline className="spf-line services" points={chart.servicesPoints} />
              </svg>
            ) : <p className="spf-empty">No trend data yet.</p>}
            <div className="spf-axis-row">
              {(data.trend.length ? data.trend.map((point) => point.label) : []).map((label, index) => (
                <span key={`${label}-${index}`}>{label}</span>
              ))}
            </div>
          </div>
        </section>

        <section className="spf-card">
          <header><h3>Revenue by Service Category</h3></header>
          <div className="spf-donut-row">
            <div className="spf-donut" style={{ background: donutGradient() }}>
              <div><strong>{money(totals.revenue)}</strong><small>Total</small></div>
            </div>
            <div className="spf-donut-legend">
              {data.categorySplit.length === 0 && <span>No category data yet.</span>}
              {data.categorySplit.map((item) => (
                <span key={item.label}><i className={item.color} /> {item.label} <b>{item.share}%</b></span>
              ))}
            </div>
          </div>
        </section>

        <section className="spf-card">
          <header><h3>Top Performers</h3></header>
          <div className="spf-top-list">
            {top.length === 0 && <p className="spf-empty">No performance data yet.</p>}
            {top.map((entry, index) => {
              const member = staff.find((item) => item.id === entry.staffId);
              return (
                <div className="spf-top-row" key={entry.staffId}>
                  <span className={`spf-rank r${index + 1}`}>{index + 1}</span>
                  {member?.photoUrl
                    ? <img src={member.photoUrl} alt="" />
                    : <span className="spf-avatar" style={{ backgroundColor: avatarColor(entry.staffId) }}>{member?.name[0] ?? "?"}</span>}
                  <span><strong>{member?.name ?? entry.staffId}</strong></span>
                  <b>{money(entry.revenue)}</b>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className="spf-card spf-table-card">
        <header className="spf-table-head">
          <nav className="spf-tabs">
            {TABS.map((label) => <button key={label} type="button" className={tab === label ? "active" : ""} onClick={() => setTab(label)}>{label}</button>)}
          </nav>
          <label className="spf-search"><Search aria-hidden="true" /><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search staff..." aria-label="Search staff" /></label>
        </header>

        {tab === "Staff Performance" ? (
          <div className="spf-table-wrap">
            <table className="spf-table">
              <thead><tr>
                <th><button type="button" className="spf-sort" onClick={() => toggleSort("name")}>Staff <ArrowUpDown aria-hidden="true" /></button></th>
                <th><button type="button" className="spf-sort" onClick={() => toggleSort("revenue")}>Total Revenue <ArrowUpDown aria-hidden="true" /></button></th>
                <th><button type="button" className="spf-sort" onClick={() => toggleSort("services")}>Services <ArrowUpDown aria-hidden="true" /></button></th>
                <th><button type="button" className="spf-sort" onClick={() => toggleSort("packages")}>Packages <ArrowUpDown aria-hidden="true" /></button></th>
                <th>Avg. Ticket (₹)</th>
                <th>Performance Score</th>
                <th>Target (₹)</th>
                <th>Achievement</th>
                <th>Rating</th>
                <th>Actions</th>
              </tr></thead>
              <tbody>
                {paged.map((member) => {
                  const entry = recordMap.get(member.id);
                  const achievement = entry?.target ? Math.round((entry.revenue / entry.target) * 100) : 0;
                  return (
                    <tr key={member.id}>
                      <td><span className="spf-person">
                        {member.photoUrl
                          ? <img src={member.photoUrl} alt="" />
                          : <span className="spf-avatar" style={{ backgroundColor: avatarColor(member.id) }}>{member.name[0]}</span>}
                        <strong>{member.name}</strong>
                      </span></td>
                      <td className="spf-revenue">{money(entry?.revenue ?? 0)}</td>
                      <td>{entry?.services ?? 0}</td>
                      <td>{entry?.packages ?? 0}</td>
                      <td>{entry?.services ? Math.round((entry.revenue / entry.services)).toLocaleString("en-IN") : "—"}</td>
                      <td><span className="spf-score"><span>{entry?.score ?? 0}/100</span><i><b style={{ width: `${entry?.score ?? 0}%` }} className={(entry?.score ?? 0) < 82 ? "low" : ""} /></i></span></td>
                      <td>{money(entry?.target ?? 0)}</td>
                      <td><span className={`spf-achievement ${achievement >= 100 ? "good" : "low"}`}>{achievement}%</span></td>
                      <td><span className="spf-rating"><Star aria-hidden="true" /> {(entry?.rating ?? 0).toFixed(1)}</span></td>
                      <td><div className="spf-actions"><button aria-label={`Edit ${member.name}'s performance`} onClick={() => openEdit(member)}><Pencil aria-hidden="true" /></button></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {paged.length === 0 && (loading ? <SkeletonLoader variant="table" label="Loading performance" rows={5} /> : <p className="spf-empty">No staff to show yet.</p>)}
          </div>
        ) : (
          <div className="spf-service-wise">
            {data.categorySplit.length === 0 && <p className="spf-empty">No category data yet.</p>}
            {data.categorySplit.map((item) => (
              <div className="spf-service-row" key={item.label}>
                <i className={item.color} /><strong>{item.label}</strong>
                <span>{item.share}% of revenue</span>
                <b>{money(Math.round((totals.revenue * item.share) / 100))}</b>
              </div>
            ))}
          </div>
        )}

        <footer className="spf-footer">
          <span>Showing {rows.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, rows.length)} of {rows.length} staff</span>
          <div className="spf-pager">
            <button type="button" aria-label="Previous" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => <button key={number} type="button" className={number === currentPage ? "active" : ""} onClick={() => setPage(number)}>{number}</button>)}
            <button type="button" aria-label="Next" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
          </div>
          <label>Rows per page: <select value={rowsPerPage} onChange={(event) => { setRowsPerPage(Number(event.target.value)); setPage(1); }}>{ROWS_OPTIONS.map((n) => <option key={n}>{n}</option>)}</select></label>
        </footer>
      </section>

      {editFor && (
        <div className="spf-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditFor(null); }}>
          <form ref={dialogRef} className="spf-dialog" role="dialog" aria-modal="true" aria-labelledby="spf-edit-title" onSubmit={saveEdit}>
            <header className="spf-dialog-head">
              <h2 id="spf-edit-title">Edit Performance · {editFor.name}</h2>
              <button type="button" aria-label="Close" onClick={() => setEditFor(null)}><X aria-hidden="true" /></button>
            </header>
            <div className="spf-dialog-body">
              {([
                ["revenue", "Total Revenue (₹)", "0"],
                ["services", "Services Count", "1"],
                ["packages", "Packages Sold", "1"],
                ["score", "Performance Score (0–100)", "0.1"],
                ["target", "Target (₹)", "0"],
                ["rating", "Rating (0–5)", "0.1"],
              ] as const).map(([key, label, step]) => (
                <label key={key}>
                  <span>{label}</span>
                  <input
                    type="number"
                    min="0"
                    step={step}
                    value={editValues[key]}
                    onChange={(event) => setEditValues({ ...editValues, [key]: event.target.value })}
                  />
                </label>
              ))}
            </div>
            <footer className="spf-dialog-foot">
              <button type="button" onClick={() => setEditFor(null)} disabled={saving}>Cancel</button>
              <button type="submit" className="primary-save" disabled={saving}>{saving ? "Saving…" : "Save Performance"}</button>
            </footer>
          </form>
        </div>
      )}

      {toast && <div className="spf-toast" role="status">{toast}</div>}
    </div>
  );
}

export default StaffPerformancePage;