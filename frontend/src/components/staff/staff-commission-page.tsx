"use client";
/* eslint-disable @next/next/no-img-element -- staff photos come from R2 */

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
  Gift,
  Package,
  Pencil,
  Plus,
  Search,
  Settings,
  Sparkles,
  Target,
  TrendingUp,
  X,
  type LucideIcon,
} from "lucide-react";
import { StaffPageHeader } from "./staff-subnav";
import { apiFetch } from "@/lib/auth-client";
import { avatarColor } from "@/lib/avatarColor";
import type { ApiStaff } from "@/lib/staff";
import { useConfirmStore } from "@/store/confirmStore";
import "../../styles/staff-commission.css";

type IconName = "service" | "product" | "package" | "incentive";

interface Plan {
  id: string;
  name: string;
  hint: string;
  icon: IconName;
  active: boolean;
}

interface Rule {
  id: string;
  planId: string;
  active: boolean;
  type: string;
  applyTo: string;
  rate: number;
  tiered: boolean;
  tiers: Array<{ label: string; rate: number }>;
}

interface Earning {
  staffId: string;
  period: string;
  services: number;
  products: number;
  packages: number;
  commission: number;
  incentive: number;
}

interface Payout {
  id: string;
  day: string;
  label: string;
  amount: number;
}

interface Activity {
  id: string;
  message: string;
  createdAt: string;
}

interface CommissionState {
  plans: Plan[];
  rules: Rule[];
  earnings: Earning[];
  targets: { period: string; target: number; achieved: number };
  payouts: Payout[];
  activity: Activity[];
}

const PLAN_ICONS: Record<IconName, LucideIcon> = {
  service: Sparkles,
  product: Package,
  package: BarChart3,
  incentive: Gift,
};

const TABS = ["Staff Earnings", "Plan Performance", "Payout History"] as const;
type EarningsTab = (typeof TABS)[number];
const ROWS_OPTIONS = [5, 10, 18];

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function currentPeriod(): string {
  return new Date().toISOString().slice(0, 7);
}

function StaffCommissionPage() {
  const [staff, setStaff] = useState<ApiStaff[]>([]);
  const [state, setState] = useState<CommissionState>({
    plans: [], rules: [], earnings: [],
    targets: { period: currentPeriod(), target: 0, achieved: 0 },
    payouts: [], activity: [],
  });
  const [loading, setLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);
  const [tab, setTab] = useState<EarningsTab>("Staff Earnings");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"name" | null>(null);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [dialog, setDialog] = useState<"plan" | "target" | "edit" | null>(null);
  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanRate, setNewPlanRate] = useState("10");
  const [targetInput, setTargetInput] = useState("0");
  const [achievedInput, setAchievedInput] = useState("0");
  const [editFor, setEditFor] = useState<ApiStaff | null>(null);
  const [editValues, setEditValues] = useState({ services: "0", products: "0", packages: "0", commission: "0", incentive: "0" });
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmDialog = useConfirmStore((store) => store.confirm);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  // Named functions + direct calls: inline `void (async …)()` effects are dropped
  // from client bundles by the bundler, so never use that pattern here.
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [staffRes, commissionRes] = await Promise.all([
          apiFetch<{ staff: ApiStaff[] }>("/api/v1/staff"),
          apiFetch<CommissionState>("/api/v1/commission"),
        ]);
        if (active) {
          setStaff(staffRes.staff);
          setState(commissionRes);
          setSelectedPlan(commissionRes.plans[0]?.id ?? null);
          setTargetInput(String(commissionRes.targets.target));
          setAchievedInput(String(commissionRes.targets.achieved));
        }
      } catch (err) {
        if (active) showToast(err instanceof Error ? err.message : "Could not load commission data.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const rule = useMemo(
    () => state.rules.find((entry) => entry.planId === selectedPlan),
    [state.rules, selectedPlan],
  );
  const selected = state.plans.find((plan) => plan.id === selectedPlan);

  const earningMap = useMemo(() => {
    const map = new Map<string, Earning>();
    for (const entry of state.earnings) map.set(entry.staffId, entry);
    return map;
  }, [state.earnings]);

  const totals = useMemo(() => state.earnings.reduce((sum, entry) => ({
    services: sum.services + entry.services,
    products: sum.products + entry.products,
    packages: sum.packages + entry.packages,
    commission: sum.commission + entry.commission,
    incentive: sum.incentive + entry.incentive,
  }), { services: 0, products: 0, packages: 0, commission: 0, incentive: 0 }), [state.earnings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = staff.filter((member) => !q || member.name.toLowerCase().includes(q));
    if (sort === "name") rows.sort((a, b) => a.name.localeCompare(b.name));
    return rows;
  }, [staff, query, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  const progress = Math.min(100, Math.round(
    (state.targets.achieved / Math.max(1, state.targets.target)) * 100,
  ));

  async function updateRules(patch: Record<string, unknown>) {
    if (!selectedPlan) return;
    try {
      const result = await apiFetch<{ state: CommissionState }>(
        `/api/v1/commission/rules/${selectedPlan}`,
        { method: "PATCH", body: JSON.stringify(patch) },
      );
      setState(result.state);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update rules.");
    }
  }

  async function addPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newPlanName.trim()) { showToast("Enter a plan name."); return; }
    try {
      const result = await apiFetch<{ state: CommissionState; planId: string }>(
        "/api/v1/commission/plans",
        {
          method: "POST",
          body: JSON.stringify({
            name: newPlanName.trim(),
            hint: `${newPlanRate}% of value`,
            icon: "service",
          }),
        },
      );
      setState(result.state);
      setSelectedPlan(result.planId);
      setNewPlanName("");
      setDialog(null);
      showToast("Plan added.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not add the plan.");
    }
  }

  async function saveTargets(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const result = await apiFetch<{ state: CommissionState }>("/api/v1/commission/targets", {
        method: "PATCH",
        body: JSON.stringify({ target: targetInput, achieved: achievedInput }),
      });
      setState(result.state);
      setDialog(null);
      showToast("Targets updated.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update targets.");
    }
  }

  function openEdit(member: ApiStaff) {
    const entry = earningMap.get(member.id);
    setEditFor(member);
    setEditValues({
      services: String(entry?.services ?? 0),
      products: String(entry?.products ?? 0),
      packages: String(entry?.packages ?? 0),
      commission: String(entry?.commission ?? 0),
      incentive: String(entry?.incentive ?? 0),
    });
    setDialog("edit");
  }

  async function saveEarnings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editFor) return;
    try {
      const result = await apiFetch<{ state: CommissionState }>("/api/v1/commission/earnings", {
        method: "POST",
        body: JSON.stringify({
          period: state.targets.period,
          earnings: [{ staffId: editFor.id, ...editValues }],
        }),
      });
      setState(result.state);
      setDialog(null);
      setEditFor(null);
      showToast(`${editFor.name}'s earnings updated.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save earnings.");
    }
  }

  /** Toggle the green Active chip on a plan (PATCH /plans/:id). */
  async function togglePlan(plan: Plan) {
    try {
      const result = await apiFetch<{ state: CommissionState }>(
        `/api/v1/commission/plans/${plan.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            name: plan.name,
            hint: plan.hint,
            icon: plan.icon,
            active: !plan.active,
          }),
        },
      );
      setState(result.state);
      showToast(`${plan.name} ${plan.active ? "deactivated" : "activated"}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update the plan.");
    }
  }

  async function deactivatePlan(plan: Plan) {
    if (plan.active) await togglePlan(plan);
  }

  /** Delete a plan after a custom confirm alert. */
  async function deletePlan(plan: Plan) {
    const confirmed = await confirmDialog({
      title: "Delete commission plan?",
      message: `${plan.name} and its rules will be permanently deleted. Existing staff earnings are kept.`,
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      const result = await apiFetch<{ state: CommissionState }>(
        `/api/v1/commission/plans/${plan.id}`,
        { method: "DELETE" },
      );
      setState(result.state);
      if (selectedPlan === plan.id) {
        setSelectedPlan(result.state.plans[0]?.id ?? null);
      }
      showToast(`${plan.name} deleted.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete the plan.");
    }
  }

  function exportEarnings() {
    const rows = staff.map((member) => {
      const entry = earningMap.get(member.id);
      return [member.name, member.employeeCode, entry?.services ?? 0, entry?.products ?? 0,
        entry?.packages ?? 0, entry?.commission ?? 0, entry?.incentive ?? 0].join(",");
    });
    const url = URL.createObjectURL(new Blob([
      ["Staff,Employee ID,Services,Products,Packages,Commission,Incentive", ...rows].join("\n"),
    ], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `commission-${state.targets.period}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Earnings exported.");
  }

  return (
    <div className="staff-page">
      <StaffPageHeader
        actions={[{ label: "Add Plan", icon: Plus, primary: true, onClick: () => setDialog("plan") }]}
      />

      <div className="sc-head">
        <div>
          <h2>Commission &amp; Incentives</h2>
          <p>Set commission rules, manage incentives and track staff earnings.</p>
        </div>
        <div className="sc-head-controls">
          <label className="sc-date"><CalendarDays aria-hidden="true" /> {state.targets.period}</label>
        </div>
      </div>

      <div className="sc-metrics">
        {[
          { label: "Total Commission", value: money(totals.commission), icon: CircleDollarSign, tone: "violet" },
          { label: "Total Incentives", value: money(totals.incentive), icon: Gift, tone: "blue" },
          { label: "Total Payout", value: money(totals.commission + totals.incentive), icon: TrendingUp, tone: "green" },
          { label: "Avg. Earning per Staff", value: money(Math.round((totals.commission + totals.incentive) / Math.max(1, staff.length))), icon: BarChart3, tone: "amber" },
        ].map(({ label, value, icon: Icon, tone }) => (
          <div className={`sc-metric ${tone}`} key={label}>
            <span className="sc-metric-icon"><Icon aria-hidden="true" /></span>
            <span className="sc-metric-label">{label}<strong>{value}</strong></span>
          </div>
        ))}
      </div>

      <div className="sc-top-grid">
        <section className="sc-card">
          <header className="sc-card-head"><h2><Settings aria-hidden="true" /> Commission Plan Configurations</h2></header>
          <div className="sc-plan-list">
            {state.plans.length === 0 && !loading && <p className="sc-sub">No plans yet — add one to get started.</p>}
            {state.plans.map((plan) => {
              const Icon = PLAN_ICONS[plan.icon] ?? Sparkles;
              return (
                <div key={plan.id} className={`sc-plan ${selectedPlan === plan.id ? "selected" : ""}`}>
                  <button type="button" className="sc-plan-select" onClick={() => setSelectedPlan(plan.id)} aria-label={`Configure ${plan.name}`}>
                    <span className={`sc-plan-icon ${plan.icon}`}><Icon aria-hidden="true" /></span>
                    <span className="sc-plan-info"><strong>{plan.name}</strong><small>{plan.hint}</small></span>
                  </button>
                  <button
                    type="button"
                    className={`sc-chip ${plan.active ? "active" : ""}`}
                    onClick={() => togglePlan(plan)}
                    aria-label={`${plan.active ? "Deactivate" : "Activate"} ${plan.name}`}
                    title={plan.active ? "Active — click to deactivate" : "Inactive — click to activate"}
                  >
                    {plan.active ? "Active" : "Inactive"}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="sc-card">
          <header className="sc-card-head">
            <h2>Commission Rules</h2>
            {rule && (
              <span className="sc-active-control">Active
                <button type="button" role="switch" aria-checked={rule.active} aria-label="Commission rules active" className={`sc-switch ${rule.active ? "on" : ""}`} onClick={() => updateRules({ active: !rule.active })}><span /></button>
              </span>
            )}
          </header>
          {rule ? (
            <>
              <div className="sc-rule-form">
                <label><span>Commission Type</span><select value={rule.type} onChange={(event) => updateRules({ type: event.target.value })}>
                  <option value="percentage_service">Percentage of Service Value</option>
                  <option value="flat_amount">Flat Amount</option>
                  <option value="percentage_product">Percentage of Product Sale</option>
                </select></label>
                <label><span>Apply To</span><select value={rule.applyTo} onChange={(event) => updateRules({ applyTo: event.target.value })}>
                  <option value="services_all">Services (All)</option>
                  <option value="services_selected">Selected Services</option>
                  <option value="products">Products</option>
                </select></label>
                <label><span>Commission Rate</span><span className="sc-rate"><input type="number" min="0" max="100" value={rule.rate} onChange={(event) => updateRules({ rate: event.target.value })} /> <b>%</b></span></label>
                <label className="sc-check"><input type="checkbox" checked={rule.tiered} onChange={() => updateRules({ tiered: !rule.tiered })} /> Tiered Commission</label>
              </div>
              {rule.tiered && (
                <div className="sc-tier-wrap">
                  <table className="sc-tier-table">
                    <thead><tr><th>Service Value</th><th>Commission</th></tr></thead>
                    <tbody>
                      {rule.tiers.length === 0
                        ? <tr><td colSpan={2}>No tiers defined yet.</td></tr>
                        : rule.tiers.map((tier, index) => (
                          <tr key={index}><td>{tier.label}</td><td>{tier.rate}%</td></tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
              {selected && (
                <div className="sc-plan-actions">
                  <button type="button" className="sc-link" onClick={() => deactivatePlan(selected)} disabled={!selected.active}>Deactivate {selected.name}</button>
                  <button type="button" className="sc-delete" onClick={() => deletePlan(selected)}>Delete Plan</button>
                </div>
              )}
            </>
          ) : (
            <p className="sc-sub">Select or add a plan to configure its rules.</p>
          )}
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
            <button type="button" className="sc-export" onClick={exportEarnings}><Download aria-hidden="true" /> Export</button>
          </header>
          {tab === "Staff Earnings" && (
            <>
              <div className="sc-table-tools">
                <label><Search aria-hidden="true" /> <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search staff..." aria-label="Search staff" /></label>
              </div>
              <div className="sc-table-wrap">
                <table className="sc-table">
                  <thead><tr>
                    <th><button type="button" className="sc-sort" onClick={() => setSort(sort === "name" ? null : "name")}>Staff <ArrowUpDown aria-hidden="true" /></button></th>
                    <th>Services (₹)</th><th>Products (₹)</th><th>Packages (₹)</th><th>Commission (₹)</th><th>Incentive (₹)</th><th>Total Earning (₹)</th><th>Actions</th>
                  </tr></thead>
                  <tbody>
                    {paged.map((member) => {
                      const entry = earningMap.get(member.id);
                      return (
                        <tr key={member.id}>
                          <td><span className="sc-person">
                            {member.photoUrl
                              ? <img src={member.photoUrl} alt="" />
                              : <span className="sc-avatar-fallback" style={{ backgroundColor: avatarColor(member.id) }}>{member.name[0]}</span>}
                            <strong>{member.name}</strong>
                          </span></td>
                          <td>{entry?.services.toLocaleString("en-IN") ?? "—"}</td>
                          <td>{entry?.products.toLocaleString("en-IN") ?? "—"}</td>
                          <td>{entry?.packages.toLocaleString("en-IN") ?? "—"}</td>
                          <td>{entry?.commission.toLocaleString("en-IN") ?? "—"}</td>
                          <td>{entry?.incentive.toLocaleString("en-IN") ?? "—"}</td>
                          <td><span className="sc-earning">{entry ? money(entry.commission + entry.incentive) : "—"}</span></td>
                          <td><div className="sc-actions"><button aria-label={`Edit ${member.name}'s earnings`} onClick={() => openEdit(member)}><Pencil aria-hidden="true" /></button></div></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {paged.length === 0 && <p className="sc-sub">No staff to show yet.</p>}
              </div>
              <footer className="sc-footer">
                <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} staff</span>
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
              {state.plans.map((plan) => (
                <div className="sc-simple-row" key={plan.id}>
                  <strong>{plan.name}</strong>
                  <span>{state.rules.find((r) => r.planId === plan.id)?.rate ?? 0}% rate</span>
                  <span className={`sc-chip ${plan.active ? "active" : ""}`}>{plan.active ? "Active" : "Inactive"}</span>
                </div>
              ))}
            </div>
          )}
          {tab === "Payout History" && (
            <div className="sc-simple">
              <h3>Payout History</h3>
              {state.payouts.length === 0 && <p className="sc-sub">No payouts recorded yet.</p>}
              {state.payouts.map((payout) => (
                <div className="sc-simple-row" key={payout.id}>
                  <strong>{payout.day}</strong><span>{payout.label}</span><span>{money(payout.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="sc-side">
          <section className="sc-card">
            <header className="sc-card-head"><h2><Target aria-hidden="true" /> Incentive Targets</h2><button type="button" className="sc-link" onClick={() => { setTargetInput(String(state.targets.target)); setAchievedInput(String(state.targets.achieved)); setDialog("target"); }}>Set Targets</button></header>
            <p className="sc-sub">Monthly Target (Service Sales)</p>
            <strong className="sc-target">{money(state.targets.target)}</strong>
            <div className="sc-progress"><span style={{ width: `${progress}%` }} /></div>
            <p className="sc-sub">Achieved: {money(state.targets.achieved)} · {progress}%</p>
          </section>
          <section className="sc-card">
            <header className="sc-card-head"><h2><Check aria-hidden="true" /> Recent Activity</h2></header>
            <div className="sc-activity">
              {state.activity.length === 0 && <p className="sc-sub">No activity yet.</p>}
              {state.activity.map((item) => (
                <div key={item.id}><Check aria-hidden="true" /><span><strong>{item.message}</strong><small>{item.createdAt}</small></span></div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {dialog === "plan" && (
        <div className="sc-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <form className="sc-dialog" role="dialog" aria-modal="true" aria-labelledby="sc-plan-title" onSubmit={addPlan}>
            <header className="sc-dialog-head"><h2 id="sc-plan-title">Add Plan</h2><button type="button" aria-label="Close" onClick={() => setDialog(null)}><X aria-hidden="true" /></button></header>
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
          <form className="sc-dialog" role="dialog" aria-modal="true" aria-labelledby="sc-target-title" onSubmit={saveTargets}>
            <header className="sc-dialog-head"><h2 id="sc-target-title">Set Targets</h2><button type="button" aria-label="Close" onClick={() => setDialog(null)}><X aria-hidden="true" /></button></header>
            <div className="sc-dialog-body">
              <label><span>Monthly service sales target (₹)</span><input type="number" min="0" value={targetInput} onChange={(event) => setTargetInput(event.target.value)} /></label>
              <label><span>Achieved (₹)</span><input type="number" min="0" value={achievedInput} onChange={(event) => setAchievedInput(event.target.value)} /></label>
            </div>
            <footer className="sc-dialog-foot"><button type="button" onClick={() => setDialog(null)}>Cancel</button><button type="submit" className="primary-save">Save Targets</button></footer>
          </form>
        </div>
      )}
      {dialog === "edit" && editFor && (
        <div className="sc-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <form className="sc-dialog" role="dialog" aria-modal="true" aria-labelledby="sc-edit-title" onSubmit={saveEarnings}>
            <header className="sc-dialog-head"><h2 id="sc-edit-title">Edit Earnings · {editFor.name}</h2><button type="button" aria-label="Close" onClick={() => setDialog(null)}><X aria-hidden="true" /></button></header>
            <div className="sc-dialog-body">
              {(["services", "products", "packages", "commission", "incentive"] as const).map((key) => (
                <label key={key}><span>{key[0].toUpperCase() + key.slice(1)} (₹)</span>
                  <input type="number" min="0" value={editValues[key]} onChange={(event) => setEditValues({ ...editValues, [key]: event.target.value })} />
                </label>
              ))}
            </div>
            <footer className="sc-dialog-foot"><button type="button" onClick={() => setDialog(null)}>Cancel</button><button type="submit" className="primary-save">Save Earnings</button></footer>
          </form>
        </div>
      )}

      {toast && <div className="sc-toast" role="status">{toast}</div>}
    </div>
  );
}

export default StaffCommissionPage;