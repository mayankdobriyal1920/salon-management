"use client";
/* eslint-disable @next/next/no-img-element -- staff avatars are static assets */

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowUpDown,
  BarChart3,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Download,
  Eye,
  Gift,
  History,
  MoreHorizontal,
  Package,
  Plus,
  Search,
  Settings,
  Sparkles,
  Target,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { StaffPageHeader } from "./staff-subnav";
import {
  avatarUrl,
  buildStaff,
  codeFor,
  STORAGE_KEY,
  type StaffMember,
} from "./staff-overview-page";
import "../../styles/staff-commission.css";

interface Plan {
  id: number;
  name: string;
  hint: string;
  icon: "service" | "product" | "package" | "incentive";
  active: boolean;
}

interface Earning {
  services: number;
  products: number;
  packages: number;
  commission: number;
  incentive: number;
}

const PAY_KEY = "salondesk.commission.v1";
const ROWS_OPTIONS = [5, 10, 18];

const INITIAL_PLANS: Plan[] = [
  { id: 1, name: "Service Commission", hint: "% of service value", icon: "service", active: true },
  { id: 2, name: "Product Commission", hint: "% of product sale", icon: "product", active: true },
  { id: 3, name: "Package Commission", hint: "% of package sale", icon: "package", active: true },
  { id: 4, name: "Incentive Plan", hint: "Targets & performance based", icon: "incentive", active: true },
];

const SAMPLE_EARNINGS: Earning[] = [
  { services: 48000, products: 6500, packages: 12000, commission: 6980, incentive: 2000 },
  { services: 42500, products: 8900, packages: 10000, commission: 6185, incentive: 2500 },
  { services: 39000, products: 5400, packages: 8000, commission: 5270, incentive: 1500 },
  { services: 34500, products: 4800, packages: 6000, commission: 4810, incentive: 1500 },
  { services: 32000, products: 3900, packages: 5000, commission: 4090, incentive: 1000 },
];

const PLAN_ICONS: Record<Plan["icon"], LucideIcon> = {
  service: Sparkles,
  product: Package,
  package: BarChart3,
  incentive: Gift,
};

const TABS = ["Staff Earnings", "Plan Performance", "Payout History"] as const;
type EarningsTab = (typeof TABS)[number];

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function StaffCommissionPage() {
  const [staff, setStaff] = useState<StaffMember[]>(buildStaff);
  const [plans, setPlans] = useState<Plan[]>(INITIAL_PLANS);
  const [selectedPlan, setSelectedPlan] = useState(1);
  const [rate, setRate] = useState("10");
  const [tiered, setTiered] = useState(true);
  const [applyTo, setApplyTo] = useState("Services (All)");
  const [type, setType] = useState("Percentage of Service Value");
  const [ruleActive, setRuleActive] = useState(true);
  const [target, setTarget] = useState("50000");
  const [achieved, setAchieved] = useState("39000");
  const [tab, setTab] = useState<EarningsTab>("Staff Earnings");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"name" | "role" | null>(null);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [dialog, setDialog] = useState<"plan" | "target" | null>(null);
  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanRate, setNewPlanRate] = useState("10");
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const storedStaff = window.localStorage.getItem(STORAGE_KEY);
        const parsedStaff = storedStaff ? (JSON.parse(storedStaff) as { staff: StaffMember[] }) : null;
        const storedPay = window.localStorage.getItem(PAY_KEY);
        const parsedPay = storedPay ? JSON.parse(storedPay) as { plans: Plan[]; rate: string; tiered: boolean; target: string; achieved: string } : null;
        if (active && parsedStaff?.staff?.length) setStaff(parsedStaff.staff);
        if (active && parsedPay) {
          setPlans(parsedPay.plans ?? INITIAL_PLANS);
          setRate(parsedPay.rate ?? "10");
          setTiered(parsedPay.tiered ?? true);
          setTarget(parsedPay.target ?? "50000");
          setAchieved(parsedPay.achieved ?? "39000");
        }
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

  function persist(next: Partial<{ plans: Plan[]; rate: string; tiered: boolean; target: string; achieved: string }>, message: string) {
    const payload = { plans, rate, tiered, target, achieved, ...next };
    try { window.localStorage.setItem(PAY_KEY, JSON.stringify(payload)); } catch { /* storage unavailable */ }
    Object.entries(next).forEach(([key, value]) => {
      if (key === "plans") setPlans(value as Plan[]);
      if (key === "rate") setRate(value as string);
      if (key === "tiered") setTiered(value as boolean);
      if (key === "target") setTarget(value as string);
      if (key === "achieved") setAchieved(value as string);
    });
    showToast(message);
  }

  const earnings = useMemo(() => staff.map((member, index) => ({
    ...(SAMPLE_EARNINGS[index] ?? {
      services: 26000 + ((index * 3671) % 18000),
      products: 3200 + ((index * 619) % 5000),
      packages: 4200 + ((index * 823) % 7000),
      commission: index === 17 ? 7779 : 7778,
      incentive: index === 17 ? 1228 : 1231,
    }),
  })), [staff]);

  const totals = useMemo(() => earnings.reduce((sum, entry) => ({
    services: sum.services + entry.services,
    products: sum.products + entry.products,
    packages: sum.packages + entry.packages,
    commission: sum.commission + entry.commission,
    incentive: sum.incentive + entry.incentive,
  }), { services: 0, products: 0, packages: 0, commission: 0, incentive: 0 }), [earnings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = staff.map((member, index) => ({ member, earning: earnings[index] }))
      .filter(({ member }) => !q || `${member.name} ${member.role}`.toLowerCase().includes(q));
    if (sort === "name") rows.sort((a, b) => a.member.name.localeCompare(b.member.name));
    if (sort === "role") rows.sort((a, b) => a.member.role.localeCompare(b.member.role));
    return rows;
  }, [staff, earnings, query, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const progress = Math.min(100, Math.round((Number(achieved || 0) / Math.max(1, Number(target || 1))) * 100));

  function addPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newPlanName.trim()) { showToast("Enter a plan name."); return; }
    const id = Math.max(0, ...plans.map((plan) => plan.id)) + 1;
    persist({ plans: [...plans, { id, name: newPlanName.trim(), hint: `${newPlanRate}% of value`, icon: "service", active: true }] }, "Plan added.");
    setSelectedPlan(id);
    setNewPlanName("");
    setDialog(null);
  }

  return (
    <div className="staff-page">
      <StaffPageHeader
        actions={[
          { label: "Add Plan", icon: Plus, primary: true, onClick: () => setDialog("plan") },
        ]}
      />

      <div className="sc-head">
        <div>
          <h2>Commission &amp; Incentives</h2>
          <p>Set commission rules, manage incentives and track staff earnings.</p>
        </div>
        <div className="sc-head-controls">
          <label className="sc-date"><CalendarDays aria-hidden="true" /> 01 Dec 2026 – 15 Dec 2026</label>
          <select aria-label="Filter staff"><option>All Staff</option>{[...new Set(staff.map((s) => s.role))].map((role) => <option key={role}>{role}</option>)}</select>
        </div>
      </div>

      <div className="sc-metrics">
        {[
          { label: "Total Commission", value: money(totals.commission), delta: "+12.6%", icon: CircleDollarSign, tone: "violet" },
          { label: "Total Incentives", value: money(totals.incentive), delta: "+8.4%", icon: Gift, tone: "blue" },
          { label: "Total Payout", value: money(totals.commission + totals.incentive), icon: TrendingUp, tone: "green" },
          { label: "Avg. Earning per Staff", value: money(Math.round((totals.commission + totals.incentive) / Math.max(1, staff.length))), delta: "+10.2%", icon: BarChart3, tone: "amber" },
        ].map(({ label, value, delta, icon: Icon, tone }) => (
          <div className={`sc-metric ${tone}`} key={label}>
            <span className="sc-metric-icon"><Icon aria-hidden="true" /></span>
            <span className="sc-metric-label">{label}<strong>{value}</strong></span>
            {delta && <small><TrendingUp aria-hidden="true" /> {delta}</small>}
          </div>
        ))}
      </div>

      <div className="sc-top-grid">
        <section className="sc-card">
          <header className="sc-card-head"><h2><Settings aria-hidden="true" /> Commission Plan Configurations</h2></header>
          <div className="sc-plan-list">
            {plans.map((plan) => {
              const Icon = PLAN_ICONS[plan.icon] ?? Sparkles;
              return (
                <button key={plan.id} type="button" className={`sc-plan ${selectedPlan === plan.id ? "selected" : ""}`} onClick={() => setSelectedPlan(plan.id)}>
                  <span className={`sc-plan-icon ${plan.icon}`}><Icon aria-hidden="true" /></span>
                  <span className="sc-plan-info"><strong>{plan.name}</strong><small>{plan.hint}</small></span>
                  <span className={`sc-chip ${plan.active ? "active" : ""}`}>{plan.active ? "Active" : "Inactive"}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="sc-card">
          <header className="sc-card-head">
            <h2>Service Commission Rules</h2>
            <span className="sc-active-control">Active
              <button type="button" role="switch" aria-checked={ruleActive} aria-label="Commission rules active" className={`sc-switch ${ruleActive ? "on" : ""}`} onClick={() => setRuleActive(!ruleActive)}><span /></button>
            </span>
          </header>
          <div className="sc-rule-form">
            <label><span>Commission Type</span><select value={type} onChange={(event) => setType(event.target.value)}>
              <option>Percentage of Service Value</option><option>Flat Amount</option><option>Percentage of Product Sale</option>
            </select></label>
            <label><span>Apply To</span><select value={applyTo} onChange={(event) => setApplyTo(event.target.value)}>
              <option>Services (All)</option><option>Selected Services</option><option>Products</option>
            </select></label>
            <label><span>Commission Rate</span><span className="sc-rate"><input type="number" min="0" value={rate} onChange={(event) => persist({ rate: event.target.value }, "Commission rate updated.")} /> <b>%</b></span></label>
            <label className="sc-check"><input type="checkbox" checked={tiered} onChange={() => persist({ tiered: !tiered }, "Tiered commission updated.")} /> Tiered Commission</label>
          </div>
          <div className="sc-tier-wrap">
            <table className="sc-tier-table">
              <thead><tr><th>Service Value (₹)</th><th>Commission</th></tr></thead>
              <tbody>
                <tr><td>Up to 1,000</td><td>10%</td></tr>
                <tr><td>1,001 – 3,000</td><td>12%</td></tr>
                <tr><td>Above 3,000</td><td>15%</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="sc-card sc-split">
          <header className="sc-card-head"><h2>Commission Split (Current Period)</h2></header>
          <div className="sc-donut-row">
            <div className="sc-donut" style={{ background: "conic-gradient(var(--primary-strong) 0 73%, var(--info) 73% 87%, var(--success) 87% 96%, var(--warning) 96% 100%)" }}>
              <div><strong>{money(totals.commission + totals.incentive)}</strong><small>Total</small></div>
            </div>
            <div className="sc-donut-legend">
              {[["Services", "73%", "violet"], ["Products", "14%", "blue"], ["Packages", "9%", "green"], ["Incentives", "4%", "amber"]].map(([label, value, tone]) => (
                <span key={label}><i className={tone} /> {label} <b>{value}</b></span>
              ))}
            </div>
          </div>
        </section>
      </div>

      <div className="sc-bottom-grid">
        <section className="sc-card">
          <header className="sc-card-head">
            <nav className="sc-tabs">
              {TABS.map((label) => <button key={label} type="button" className={tab === label ? "active" : ""} onClick={() => setTab(label)}>{label}</button>)}
            </nav>
            <button type="button" className="sc-export" onClick={() => showToast("Earnings exported.")}><Download aria-hidden="true" /> Export</button>
          </header>
          {tab === "Staff Earnings" && (
            <>
              <div className="sc-table-tools">
                <label><Search aria-hidden="true" /> <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search staff..." aria-label="Search staff" /></label>
              </div>
              <div className="sc-table-wrap">
                <table className="sc-table">
                  <thead><tr>
                    <th className="sc-check"><input type="checkbox" aria-label="Select page" checked={paged.length > 0 && paged.every(({ member }) => checked.has(member.id))} onChange={(event) => setChecked(event.target.checked ? new Set(paged.map(({ member }) => member.id)) : new Set())} /></th>
                    <th><button type="button" className="sc-sort" onClick={() => setSort(sort === "name" ? null : "name")}>Staff <ArrowUpDown aria-hidden="true" /></button></th>
                    <th><button type="button" className="sc-sort" onClick={() => setSort(sort === "role" ? null : "role")}>Role <ArrowUpDown aria-hidden="true" /></button></th>
                    <th>Services (₹)</th><th>Products (₹)</th><th>Packages (₹)</th><th>Commission (₹)</th><th>Incentive (₹)</th><th>Total Earning (₹)</th><th>Actions</th>
                  </tr></thead>
                  <tbody>
                    {paged.map(({ member, earning }) => (
                      <tr key={member.id}>
                        <td className="sc-check"><input type="checkbox" checked={checked.has(member.id)} aria-label={`Select ${member.name}`} onChange={() => setChecked((prev) => { const next = new Set(prev); if (next.has(member.id)) next.delete(member.id); else next.add(member.id); return next; })} /></td>
                        <td><span className="sc-person">{avatarUrl(member) && <img src={avatarUrl(member)!} alt="" />}<strong>{member.name}</strong></span></td>
                        <td><span className="sc-role">{member.role}</span></td>
                        <td>{earning.services.toLocaleString("en-IN")}</td>
                        <td>{earning.products.toLocaleString("en-IN")}</td>
                        <td>{earning.packages.toLocaleString("en-IN")}</td>
                        <td>{earning.commission.toLocaleString("en-IN")}</td>
                        <td>{earning.incentive.toLocaleString("en-IN")}</td>
                        <td><span className="sc-earning">{money(earning.commission + earning.incentive)}</span></td>
                        <td><div className="sc-actions"><button aria-label={`View ${member.name}`} onClick={() => showToast(`${member.name} · ${codeFor(member.id)}`)}><Eye aria-hidden="true" /></button><button aria-label="More" onClick={() => showToast("More earnings actions")}><MoreHorizontal aria-hidden="true" /></button></div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <footer className="sc-footer">
                <span>Showing {(currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} staff</span>
                <div className="sc-pager">
                  <button type="button" aria-label="Previous" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
                  {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => <button key={number} type="button" className={number === currentPage ? "active" : ""} onClick={() => setPage(number)}>{number}</button>)}
                  <button type="button" aria-label="Next" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
                </div>
                <label>Rows per page: <select value={rowsPerPage} onChange={(event) => { setRowsPerPage(Number(event.target.value)); setPage(1); }}>{ROWS_OPTIONS.map((n) => <option key={n}>{n}</option>)}</select></label>
              </footer>
            </>
          )}
          {tab === "Plan Performance" && (
            <div className="sc-simple">
              <h3>Plan Performance</h3>
              {plans.map((plan) => <div className="sc-simple-row" key={plan.id}><strong>{plan.name}</strong><span>{plan.hint}</span><span className={`sc-chip ${plan.active ? "active" : ""}`}>{plan.active ? "Active" : "Inactive"}</span></div>)}
            </div>
          )}
          {tab === "Payout History" && (
            <div className="sc-simple">
              <h3>Payout History</h3>
              <div className="sc-simple-row"><strong>15 Dec 2026</strong><span>Monthly payout</span><span>{money(totals.commission + totals.incentive)}</span></div>
              <div className="sc-simple-row"><strong>01 Dec 2026</strong><span>Commission calculated</span><span>{money(totals.commission)}</span></div>
              <div className="sc-simple-row"><strong>30 Nov 2026</strong><span>Incentive credited</span><span>{money(totals.incentive)}</span></div>
            </div>
          )}
        </section>

        <div className="sc-side">
          <section className="sc-card">
            <header className="sc-card-head"><h2><Target aria-hidden="true" /> Incentive Targets</h2><button type="button" className="sc-link" onClick={() => setDialog("target")}>Set Targets</button></header>
            <p className="sc-sub">Monthly Target (Service Sales)</p>
            <strong className="sc-target">{money(Number(target || 0))}</strong>
            <div className="sc-progress"><span style={{ width: `${progress}%` }} /></div>
            <p className="sc-sub">Achieved: {money(Number(achieved || 0))} · {progress}%</p>
          </section>
          <section className="sc-card">
            <header className="sc-card-head"><h2><History aria-hidden="true" /> Recent Activity</h2><button type="button" className="sc-link" onClick={() => showToast("All activity is shown below.")}>View All</button></header>
            <div className="sc-activity">
              <div><Check aria-hidden="true" /><span><strong>Commission calculated</strong><small>Today, 10:30 AM</small></span></div>
              <div><Gift aria-hidden="true" /><span><strong>Incentive credited for Neha Sharma</strong><small>Today, 09:45 AM</small></span></div>
              <div><Settings aria-hidden="true" /><span><strong>Commission plan updated</strong><small>14 Dec 2026, 06:10 PM</small></span></div>
            </div>
          </section>
        </div>
      </div>

      {dialog === "plan" && (
        <div className="sc-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <form className="sc-dialog" role="dialog" aria-modal="true" aria-labelledby="sc-plan-title" onSubmit={addPlan}>
            <header className="sc-dialog-head"><h2 id="sc-plan-title">Add Plan</h2><button type="button" aria-label="Close" onClick={() => setDialog(null)}>×</button></header>
            <div className="sc-dialog-body">
              <label><span>Plan name</span><input value={newPlanName} onChange={(event) => setNewPlanName(event.target.value)} required placeholder="e.g. Weekend Bonus" /></label>
              <label><span>Rate (%)</span><input type="number" min="0" max="100" value={newPlanRate} onChange={(event) => setNewPlanRate(event.target.value)} /></label>
            </div>
            <footer className="sc-dialog-foot"><button type="button" onClick={() => setDialog(null)}>Cancel</button><button type="submit" className="primary-save">Add Plan</button></footer>
          </form>
        </div>
      )}
      {dialog === "target" && (
        <div className="sc-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <form className="sc-dialog" role="dialog" aria-modal="true" aria-labelledby="sc-target-title" onSubmit={(event) => { event.preventDefault(); persist({ target, achieved }, "Targets updated."); setDialog(null); }}>
            <header className="sc-dialog-head"><h2 id="sc-target-title">Set Targets</h2><button type="button" aria-label="Close" onClick={() => setDialog(null)}>×</button></header>
            <div className="sc-dialog-body">
              <label><span>Monthly service sales target (₹)</span><input type="number" min="1" value={target} onChange={(event) => setTarget(event.target.value)} /></label>
              <label><span>Achieved (₹)</span><input type="number" min="0" value={achieved} onChange={(event) => setAchieved(event.target.value)} /></label>
            </div>
            <footer className="sc-dialog-foot"><button type="button" onClick={() => setDialog(null)}>Cancel</button><button type="submit" className="primary-save">Save Targets</button></footer>
          </form>
        </div>
      )}

      {toast && <div className="sc-toast" role="status">{toast}</div>}
    </div>
  );
}

export default StaffCommissionPage;
