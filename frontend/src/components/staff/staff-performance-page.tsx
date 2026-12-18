"use client";
/* eslint-disable @next/next/no-img-element -- staff avatars are static assets */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  MoreHorizontal,
  Search,
  Star,
  TrendingUp,
} from "lucide-react";
import { StaffPageHeader } from "./staff-subnav";
import {
  avatarUrl,
  buildStaff,
  codeFor,
  STORAGE_KEY,
  type StaffMember,
} from "./staff-overview-page";
import "../../styles/staff-performance.css";

interface Performance {
  revenue: number;
  services: number;
  packages: number;
  score: number;
  target: number;
  rating: number;
}

const SAMPLE: Performance[] = [
  { revenue: 158900, services: 540, packages: 28, score: 94, target: 150000, rating: 4.9 },
  { revenue: 124450, services: 420, packages: 24, score: 91, target: 120000, rating: 4.8 },
  { revenue: 98320, services: 360, packages: 18, score: 86, target: 100000, rating: 4.6 },
  { revenue: 92560, services: 310, packages: 20, score: 85, target: 95000, rating: 4.5 },
  { revenue: 76880, services: 280, packages: 14, score: 79, target: 90000, rating: 4.3 },
];

const CATEGORY_SPLIT = [
  { label: "Hair Services", value: 42, color: "violet" },
  { label: "Skin & Facial", value: 24, color: "blue" },
  { label: "Spa & Wellness", value: 15, color: "green" },
  { label: "Nail Services", value: 11, color: "amber" },
  { label: "Others", value: 8, color: "pink" },
];

const TABS = ["Staff Performance", "Service-wise Performance"] as const;
const ROWS_OPTIONS = [5, 10, 18];

function buildPerformance(count: number): Performance[] {
  return Array.from({ length: count }, (_, index) => SAMPLE[index] ?? {
    revenue: index === 17 ? 17954 : 17953,
    services: index % 13 < 4 ? 43 : 42,
    packages: index >= 5 && index <= 14 ? 2 : 0,
    score: index === 17 ? 94 : 87,
    target: 75000 + ((index * 4321) % 40000),
    rating: 4.0 + ((index % 5) / 10),
  });
}

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function StaffPerformancePage() {
  const [staff, setStaff] = useState<StaffMember[]>(buildStaff);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Staff Performance");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"name" | "revenue" | "services" | "packages" | null>(null);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        const parsed = stored ? (JSON.parse(stored) as { staff: StaffMember[] }) : null;
        if (active && parsed?.staff?.length) setStaff(parsed.staff);
      } catch { /* fall back to sample data */ }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const performance = useMemo(() => buildPerformance(staff.length), [staff.length]);
  const totals = useMemo(() => performance.reduce((sum, entry) => ({
    revenue: sum.revenue + entry.revenue,
    services: sum.services + entry.services,
    packages: sum.packages + entry.packages,
    score: sum.score + entry.score,
  }), { revenue: 0, services: 0, packages: 0, score: 0 }), [performance]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = staff.map((member, index) => ({ member, perf: performance[index] }))
      .filter(({ member }) => !q || `${member.name} ${member.role}`.toLowerCase().includes(q));
    if (sort === "name") list.sort((a, b) => a.member.name.localeCompare(b.member.name));
    if (sort === "revenue") list.sort((a, b) => b.perf.revenue - a.perf.revenue);
    if (sort === "services") list.sort((a, b) => b.perf.services - a.perf.services);
    if (sort === "packages") list.sort((a, b) => b.perf.packages - a.perf.packages);
    return list;
  }, [staff, performance, query, sort]);

  const top = useMemo(() => [...rows].sort((a, b) => b.perf.revenue - a.perf.revenue).slice(0, 3), [rows]);
  const totalPages = Math.max(1, Math.ceil(rows.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = rows.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  function exportRows() {
    const csv = ["Staff,Role,Total Revenue,Services,Packages,Avg Ticket,Performance Score,Target,Achievement,Rating", ...rows.map(({ member, perf }) => [
      member.name, member.role, perf.revenue, perf.services, perf.packages,
      Math.round(perf.revenue / perf.services), `${perf.score}/100`, perf.target,
      `${Math.round(perf.revenue / perf.target * 100)}%`, perf.rating,
    ].join(","))].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "staff-performance.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Performance report exported.");
  }

  function toggleSort(field: NonNullable<typeof sort>) {
    setSort(sort === field ? null : field);
  }

  return (
    <div className="staff-page">
      <StaffPageHeader
        actions={[
          { label: "Export", icon: Download, onClick: exportRows },
        ]}
      />

      <div className="spf-head">
        <div>
          <h2>Staff Performance</h2>
          <p>Track staff productivity, sales, services and overall performance.</p>
        </div>
        <div className="spf-head-controls">
          <label className="spf-date"><CalendarDays aria-hidden="true" /> 01 Dec 2026 – 15 Dec 2026</label>
          <select aria-label="Filter staff"><option>All Staff</option>{[...new Set(staff.map((member) => member.role))].sort().map((role) => <option key={role}>{role}</option>)}</select>
        </div>
      </div>

      <div className="spf-metrics">
        {[
          { label: "Total Revenue", value: money(totals.revenue), delta: "+14.2%", icon: TrendingUp, tone: "violet" },
          { label: "Total Services", value: totals.services.toLocaleString("en-IN"), delta: "+11.6%", icon: Star, tone: "green" },
          { label: "Total Packages Sold", value: totals.packages.toString(), delta: "+18.1%", icon: CalendarDays, tone: "blue" },
          { label: "Avg. Performance Score", value: `${(totals.score / Math.max(1, staff.length)).toFixed(1)} / 100`, delta: "+5.9%", icon: Star, tone: "amber" },
        ].map(({ label, value, delta, icon: Icon, tone }) => (
          <div className={`spf-metric ${tone}`} key={label}>
            <span className="spf-metric-icon"><Icon aria-hidden="true" /></span>
            <span className="spf-metric-label">{label}<strong>{value}</strong></span>
            <small><TrendingUp aria-hidden="true" /> {delta}</small>
          </div>
        ))}
      </div>

      <div className="spf-charts">
        <section className="spf-card">
          <header><h3>Performance Trend</h3><div className="spf-legend"><span className="revenue">Revenue</span><span className="services">Services</span></div></header>
          <div className="spf-chart">
            <svg viewBox="0 0 460 190" role="img" aria-label="Revenue and services performance trend" preserveAspectRatio="none">
              {[0, 1, 2, 3, 4].map((index) => {
                const y = 18 + index * 38;
                return <g key={index}><line x1="42" x2="456" y1={y} y2={y} className="spf-grid" /><text x="0" y={y + 4} className="spf-axis">{["₹100K", "₹80K", "₹60K", "₹40K", "₹20K"][index]}</text></g>;
              })}
              <path className="spf-area" d="M42,130 L100,112 L158,90 L216,74 L274,50 L332,68 L390,52 L456,42 L456,170 L42,170 Z" />
              <polyline className="spf-line revenue" points="42,130 100,112 158,90 216,74 274,50 332,68 390,52 456,42" />
              <polyline className="spf-line services" points="42,150 100,140 158,124 216,112 274,100 332,106 390,96 456,104" />
            </svg>
            <div className="spf-axis-row"><span>1 Dec</span><span>3 Dec</span><span>5 Dec</span><span>7 Dec</span><span>9 Dec</span><span>11 Dec</span><span>13 Dec</span><span>15 Dec</span></div>
          </div>
        </section>

        <section className="spf-card">
          <header><h3>Revenue by Service Category</h3></header>
          <div className="spf-donut-row">
            <div className="spf-donut" style={{ background: "conic-gradient(var(--primary-strong) 0 42%, var(--info) 42% 66%, var(--success) 66% 81%, var(--warning) 81% 92%, var(--error) 92% 100%)" }}>
              <div><strong>{money(totals.revenue)}</strong><small>Total</small></div>
            </div>
            <div className="spf-donut-legend">
              {CATEGORY_SPLIT.map(({ label, value, color }) => (
                <span key={label}><i className={color} /> {label} <b>{value}%</b></span>
              ))}
            </div>
          </div>
        </section>

        <section className="spf-card">
          <header><h3>Top Performers</h3><button type="button" className="spf-link" onClick={() => showToast("Showing top 3 performers.")}>See All</button></header>
          <div className="spf-top-list">
            {top.map(({ member, perf }, index) => (
              <div className="spf-top-row" key={member.id}>
                <span className={`spf-rank r${index + 1}`}>{index + 1}</span>
                {avatarUrl(member) && <img src={avatarUrl(member)!} alt="" />}
                <span><strong>{member.name}</strong><small>{member.role}</small></span>
                <b>{money(perf.revenue)}</b>
              </div>
            ))}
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
          <>
            <div className="spf-table-wrap">
              <table className="spf-table">
                <thead><tr>
                  <th className="spf-check"><input type="checkbox" aria-label="Select page" checked={paged.length > 0 && paged.every(({ member }) => checked.has(member.id))} onChange={(event) => setChecked(event.target.checked ? new Set(paged.map(({ member }) => member.id)) : new Set())} /></th>
                  <th><button type="button" className="spf-sort" onClick={() => toggleSort("name")}>Staff <ArrowUpDown aria-hidden="true" /></button></th>
                  <th>Role</th>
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
                  {paged.map(({ member, perf }) => (
                    <tr key={member.id}>
                      <td className="spf-check"><input type="checkbox" checked={checked.has(member.id)} aria-label={`Select ${member.name}`} onChange={() => setChecked((prev) => { const next = new Set(prev); if (next.has(member.id)) next.delete(member.id); else next.add(member.id); return next; })} /></td>
                      <td><span className="spf-person">{avatarUrl(member) && <img src={avatarUrl(member)!} alt="" />}<strong>{member.name}</strong></span></td>
                      <td><span className="spf-role">{member.role}</span></td>
                      <td className="spf-revenue">{money(perf.revenue)}</td>
                      <td>{perf.services}</td>
                      <td>{perf.packages}</td>
                      <td>{Math.round(perf.revenue / Math.max(1, perf.services)).toLocaleString("en-IN")}</td>
                      <td><span className="spf-score"><span>{perf.score}/100</span><i><b style={{ width: `${perf.score}%` }} className={perf.score < 82 ? "low" : ""} /></i></span></td>
                      <td>{perf.target.toLocaleString("en-IN")}</td>
                      <td><span className={`spf-achievement ${perf.revenue >= perf.target ? "good" : "low"}`}>{Math.round(perf.revenue / perf.target * 100)}%</span></td>
                      <td><span className="spf-rating"><Star aria-hidden="true" /> {perf.rating.toFixed(1)}</span></td>
                      <td><div className="spf-actions"><button aria-label={`View ${member.name}`} onClick={() => showToast(`${member.name} · ${codeFor(member.id)}`)}><Eye aria-hidden="true" /></button><button aria-label="More" onClick={() => showToast("More actions")}><MoreHorizontal aria-hidden="true" /></button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="spf-service-wise">
            {CATEGORY_SPLIT.map(({ label, value, color }) => (
              <div className="spf-service-row" key={label}><i className={color} /><strong>{label}</strong><span>{value}% of revenue</span><b>{money(Math.round(totals.revenue * value / 100))}</b></div>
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

      {toast && <div className="spf-toast" role="status">{toast}</div>}
    </div>
  );
}

export default StaffPerformancePage;
