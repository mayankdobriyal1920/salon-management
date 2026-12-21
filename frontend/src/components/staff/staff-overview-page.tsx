"use client";
/* eslint-disable @next/next/no-img-element -- staff avatars are static assets */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  CalendarCheck,
  CalendarCog,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
  Download,
  Gauge,
  HandCoins,
  Mail,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Star,
  TrendingUp,
  Upload,
  Users,
  UserX,
  type LucideIcon,
} from "lucide-react";
import { StaffPageHeader } from "./staff-subnav";
import AddStaffModal, { type NewStaffValues } from "./add-staff-modal";
import { apiFetch } from "@/lib/auth-client";
import type { ApiStaff } from "@/lib/staff";
import "../../styles/staff-overview.css";

const WEEKDAY_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Map an API staff row onto this page's display model. */
function toStaffMember(row: ApiStaff): StaffMember {
  return {
    id: Number(row.id),
    name: row.name,
    role: row.role,
    phone: `${row.countryCode} ${row.phone}`.trim(),
    email: row.email ?? "",
    joined: row.joiningDate,
    commission: row.commission,
    shift: Math.max(0, SHIFTS.indexOf(row.shift ?? "")),
    status: 0,
    active: row.isActive,
    pic: -1,
    // Weekly pattern preview: working days become "D", the rest "O".
    plan: WEEKDAY_ORDER.map((day) => (row.workingDays.includes(day) ? "D" : "O")).join(""),
    revenue: 0,
    services: row.services.length,
    rating: 4.5,
  };
}

export interface StaffMember {
  id: number;
  name: string;
  role: string;
  phone: string;
  email: string;
  joined: string;
  commission: number;
  shift: number;
  status: number;
  active: boolean;
  pic: number;
  plan: string;
  avatar?: string;
  revenue: number;
  services: number;
  rating: number;
}

export const STORAGE_KEY = "salondesk.staff.v1";
const NAMES = "Aman Verma|Neha Sharma|Raj Mehta|Pooja Singh|Karan Mehta|Sneha Gupta|Aditya Roy|Ritika Malhotra|Priya Sharma|Arjun Rao|Asha Nair|Meera Patel|Rahul Joshi|Nisha Shah|Maya Das|Kunal Roy|Anjali Rao|Riya Jain".split("|");
const ROLES = ["Stylist", "Colourist", "Stylist", "Therapist", "Stylist", "Facialist", "Barber", "Therapist"];
export const STAFF_ROLES = ["Stylist", "Colourist", "Therapist", "Facialist", "Barber", "Receptionist", "Manager", "Assistant"];
export const SHIFTS = ["9 AM – 6 PM", "10 AM – 7 PM", "2 PM – 10 PM", "Half Day", "Off"];
export const STATUS_LABELS = ["Present", "Late", "On Leave", "Absent"];
const SEEDS = ["DDDDDHO", "DDDDDDO", "DDEEDDO", "DDDDDHO", "DEEDDDO"];
const LEGEND = [
  { code: "D", label: "Day (9 AM – 6 PM)" },
  { code: "E", label: "Evening (2 PM – 10 PM)" },
  { code: "H", label: "Half Day" },
  { code: "O", label: "Off" },
];
const PERFORMANCE_REVENUE: Record<string, [number, number, number]> = {
  "Priya Sharma": [124600, 48, 4.9],
  "Aman Verma": [98400, 41, 4.8],
  "Neha Sharma": [96200, 36, 4.8],
};

const METRICS: Array<{ label: string; icon: LucideIcon; tone: string }> = [
  { label: "Total Staff", icon: Users, tone: "violet" },
  { label: "Present", icon: CircleCheck, tone: "green" },
  { label: "On Leave", icon: CalendarDays, tone: "violet" },
  { label: "Late", icon: Clock, tone: "amber" },
  { label: "Absent", icon: UserX, tone: "red" },
  { label: "Today's Shifts", icon: CalendarDays, tone: "violet" },
  { label: "Avg. Attendance", icon: Gauge, tone: "purple" },
];

const QUICK_ACTIONS: Array<{ label: string; icon: LucideIcon }> = [
  { label: "Mark Attendance", icon: CalendarCheck },
  { label: "Apply Leave", icon: CalendarDays },
  { label: "Assign Shift", icon: CalendarCog },
  { label: "Set Commission", icon: HandCoins },
  { label: "Upload Document", icon: Upload },
  { label: "Manage Role", icon: ShieldCheck },
];

export function buildStaff(): StaffMember[] {
  return NAMES.map((name, index) => {
    const [revenue, services, rating] = PERFORMANCE_REVENUE[name] ?? [
      42000 + ((index * 7319) % 46000), 18 + (index % 22), 4.2 + ((index % 7) / 10),
    ];
    return {
      id: index + 1,
      name,
      role: ROLES[index] ?? ROLES[index % ROLES.length],
      phone: index === 1 ? "+91 98987 65432" : "",
      email: index === 1 ? "neha.sharma@salondesk.in" : "",
      joined: index === 1 ? "2024-01-10" : "",
      commission: index === 1 ? 15 : 10,
      shift: index === 10 ? 2 : [2, 5].includes(index) ? 1 : 0,
      status: index === 6 ? 1 : [7, 17].includes(index) ? 2 : 0,
      active: true,
      pic: index < 9 ? index : -1,
      plan: index === 10 ? "EEEEEEO" : SEEDS[index] ?? "DDDDDDO",
      revenue,
      services,
      rating: Math.round(rating * 10) / 10,
    };
  });
}

export function codeFor(id: number): string {
  return `STF-${String(id).padStart(3, "0")}`;
}

export function avatarUrl(member: StaffMember): string | null {
  return member.avatar ?? (member.pic >= 0 ? `/staff/staff-${member.pic}.png` : null);
}

function weekDates(offset: number): Date[] {
  return Array.from({ length: 7 }, (_, index) => new Date(2026, 11, 15 + offset * 7 + index));
}

function dateLabel(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function StaffOverviewPage() {
  const [staff, setStaff] = useState<StaffMember[]>(buildStaff);
  const [selectedId, setSelectedId] = useState(2);
  const [offset, setOffset] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [serviceOptions, setServiceOptions] = useState<Array<{ id: string; name: string }>>([]);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Real salon services feed the Add Staff modal; failure is non-fatal.
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await apiFetch<{ services?: Array<{ id: string; name: string }> }>(
          "/api/v1/onboarding/status",
        );
        if (active && Array.isArray(data.services)) setServiceOptions(data.services);
      } catch { /* no services offered yet */ }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        const parsed = stored ? (JSON.parse(stored) as { staff: StaffMember[]; selected: number }) : null;
        if (active && parsed && Array.isArray(parsed.staff) && parsed.staff.length) {
          setStaff(parsed.staff);
          setSelectedId(parsed.selected ?? 1);
        }
      } catch { /* fall back to sample data */ }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  function persist(next: StaffMember[], selected = selectedId) {
    setStaff(next);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ staff: next, selected })); } catch { /* storage unavailable */ }
  }

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const activeStaff = staff.filter((member) => member.active);
  const counts = STATUS_LABELS.map((_, index) => activeStaff.filter((member) => member.status === index).length);
  const metricValues = [
    activeStaff.length,
    counts[0] + counts[1],
    counts[2],
    counts[1],
    counts[3],
    new Set(activeStaff.filter((member) => member.shift !== 4).map((member) => member.shift)).size,
    "94.4%",
  ];
  const selected = staff.find((member) => member.id === selectedId) ?? staff[0];
  const rosterStaff = activeStaff.slice(0, 5);
  const dates = weekDates(offset);
  const topPerformers = useMemo(() => [...staff].sort((a, b) => b.revenue - a.revenue).slice(0, 3), [staff]);

  function selectPerson(id: number) {
    setSelectedId(id);
    persist(staff, id);
  }

  function cycleSlot(memberId: number, day: number) {
    const next = staff.map((member) => {
      if (member.id !== memberId) return member;
      const plan = member.plan.padEnd(7, "D").split("");
      const cycle = ["D", "E", "H", "O"];
      const currentIndex = Math.max(0, cycle.indexOf(plan[day]));
      plan[day] = cycle[(currentIndex + 1) % cycle.length];
      return { ...member, plan: plan.join("") };
    });
    persist(next);
    showToast("Shift updated for this slot.");
  }

  /** Creates the staff member via POST /api/v1/staff, then shows them here. */
  async function addNewStaff(values: NewStaffValues) {
    const form = new FormData();
    form.set("name", values.name);
    form.set("employeeCode", values.employeeId);
    form.set("countryCode", values.countryCode);
    form.set("mobile", values.mobile);
    form.set("email", values.email);
    form.set("gender", values.gender);
    form.set("dob", values.dob);
    form.set("joiningDate", values.joiningDate);
    form.set("active", String(values.active));
    form.set("staffType", values.staffType);
    form.set("role", values.role);
    form.set("permissions", JSON.stringify(values.permissions));
    form.set("serviceIds", JSON.stringify(values.serviceIds));
    form.set("shift", values.shift);
    form.set("workingDays", JSON.stringify(values.workingDays));
    form.set("commission", String(values.commission));
    form.set("productCommission", String(values.productCommission));
    form.set("target", String(values.target));
    form.set("bonus", String(values.bonus));
    if (values.photoFile) form.set("photo", values.photoFile);

    const data = await apiFetch<{ staff: ApiStaff }>("/api/v1/staff", {
      method: "POST",
      body: form,
    });
    const entry = toStaffMember(data.staff);
    const next = [...staff.filter((member) => member.id !== entry.id), entry];
    persist(next, entry.id);
    setModalOpen(false);
    showToast(`${values.name} added to the team.`);
  }

  function exportList() {
    const csv = ["Name,Role,Status,Shift,Commission", ...activeStaff.map((member) =>
      [member.name, member.role, STATUS_LABELS[member.status], SHIFTS[member.shift], `${member.commission}%`].join(",")
    )].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "salondesk-staff.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Staff list exported.");
  }

  return (
    <div className="staff-page">
      <StaffPageHeader
        actions={[
          { label: "Add Staff", icon: Plus, primary: true, onClick: () => setModalOpen(true) },
          { label: "Bulk Import", icon: Upload, onClick: () => showToast("Bulk import requires a staff data file.") },
          { label: "Export", icon: Download, onClick: exportList },
        ]}
      />

      <div className="st-metrics">
        {METRICS.map(({ label, icon: Icon, tone }, index) => (
          <button type="button" className={`st-metric ${tone}`} key={label} onClick={() => showToast(`${label}: ${metricValues[index]}`)}>
            <span className="st-metric-icon"><Icon aria-hidden="true" /></span>
            <span className="st-metric-label">{label}</span>
            <strong>{metricValues[index]}</strong>
            {index === 6 && <small><TrendingUp aria-hidden="true" /> +2.8%</small>}
          </button>
        ))}
      </div>

      <div className="st-grid-row">
        {/* Attendance -------------------------------------------------- */}
        <section className="st-card">
          <header className="st-card-head">
            <h2><Users aria-hidden="true" /> Today&apos;s Attendance ({activeStaff.length})</h2>
            <button type="button" className="st-link" onClick={() => showToast("Full attendance list is in the Attendance tab.")}>View Full <ArrowRight aria-hidden="true" /></button>
          </header>
          <div className="st-table-wrap">
            <table className="st-table">
              <thead><tr><th>Staff Name</th><th>Role</th><th>Shift</th><th>Status</th></tr></thead>
              <tbody>
                {activeStaff.slice(0, 8).map((member) => (
                  <tr key={member.id} onClick={() => selectPerson(member.id)}>
                    <td>
                      <span className="st-person">
                        {avatarUrl(member) ? <img src={avatarUrl(member)!} alt="" /> : <span className="st-avatar-fallback">{member.name[0]}</span>}
                        <span>{member.name}</span>
                      </span>
                    </td>
                    <td className="st-muted">{member.role}</td>
                    <td className="st-muted">{SHIFTS[member.shift]}</td>
                    <td>
                      <span className={`st-status s${member.status}`}>
                        {member.status === 0 && <Check aria-hidden="true" />}
                        {member.status === 1 ? <Clock aria-hidden="true" /> : null}
                        {member.status === 2 && <CalendarDays aria-hidden="true" />}
                        {STATUS_LABELS[member.status]}{member.status === 1 ? " (15m)" : ""}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Roster ------------------------------------------------------ */}
        <section className="st-card">
          <header className="st-card-head">
            <h2><CalendarCheck aria-hidden="true" /> Weekly Shift Schedule</h2>
            <div className="st-week-nav">
              <button type="button" aria-label="Previous week" onClick={() => setOffset(offset - 1)}><ChevronLeft aria-hidden="true" /></button>
              <strong>{dateLabel(dates[0]).replace(/ \d{4}$/, "")} – {dateLabel(dates[6])}</strong>
              <button type="button" aria-label="Next week" onClick={() => setOffset(offset + 1)}><ChevronRight aria-hidden="true" /></button>
            </div>
          </header>
          <div className="st-roster-wrap">
            <div className="st-roster" style={{ gridTemplateColumns: `minmax(5.5em, 1.1fr) repeat(7, minmax(2.5em, 1fr))` }}>
              <div className="st-roster-head">Staff</div>
              {dates.map((date, index) => (
                <div key={date.toISOString()} className={`st-roster-head ${offset === 0 && index === 1 ? "today" : ""}`}>
                  {date.toLocaleDateString("en-US", { weekday: "short" })}<br />{date.getDate()}
                </div>
              ))}
              {rosterStaff.map((member) => (
                <div key={member.id} className="st-roster-row">
                  <div className="st-roster-name" onClick={() => selectPerson(member.id)}>
                    {avatarUrl(member) && <img src={avatarUrl(member)!} alt="" />}
                    <span>{member.name.split(" ")[0]} {member.name.split(" ").slice(-1)[0][0]}.</span>
                  </div>
                  {dates.map((date, day) => {
                    const code = (member.plan.padEnd(7, "D").split("")[day] ?? "D") as "D" | "E" | "H" | "O";
                    return (
                      <button key={date.toISOString()} type="button" className={`st-slot ${code.toLowerCase()}`} onClick={() => cycleSlot(member.id, day)} aria-label={`${member.name} ${dateLabel(date)} ${code}`}>
                        {code}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="st-legend">
            {LEGEND.map(({ code, label }) => <span key={code}><i className={code.toLowerCase()}>{code}</i> = {label}</span>)}
          </div>
        </section>

        {/* Profile ----------------------------------------------------- */}
        <section className="st-card">
          <header className="st-card-head">
            <h2>Staff Profile</h2>
            <button type="button" className="st-link" onClick={() => showToast(`Profile: ${selected.name}`)}>View Full Profile <ArrowRight aria-hidden="true" /></button>
          </header>
          <div className="st-profile-id">
            {avatarUrl(selected) ? <img src={avatarUrl(selected)!} alt="" /> : <span className="st-avatar-fallback large">{selected.name[0]}</span>}
            <div>
              <strong>{selected.name}</strong>
              <small>{selected.role}</small>
            </div>
            <span className={`st-status s${selected.active ? 0 : 3}`}>{selected.active ? "Active" : "Inactive"}</span>
          </div>
          <div className="st-contacts">
            <span><Phone aria-hidden="true" /> {selected.phone || "—"}</span>
            <span><Mail aria-hidden="true" /> {selected.email || "—"}</span>
          </div>
          <dl className="st-profile-list">
            <div><dt>Employee ID</dt><dd>{codeFor(selected.id)}</dd></div>
            <div><dt>Joining Date</dt><dd>{selected.joined ? dateLabel(new Date(`${selected.joined}T12:00:00`)) : "—"}</dd></div>
            <div><dt>Role</dt><dd>{selected.role}</dd></div>
            <div><dt>Shift</dt><dd>{selected.shift === 0 ? `Day (${SHIFTS[selected.shift]})` : SHIFTS[selected.shift]}</dd></div>
            <div><dt>Commission</dt><dd>{selected.commission}%</dd></div>
            <div><dt>Status</dt><dd><span className={`st-status s${selected.active ? 0 : 3}`}>{selected.active ? "Active" : "Inactive"}</span></dd></div>
          </dl>
          <div className="st-profile-actions">
            <button type="button" onClick={() => showToast(`Editing ${selected.name}`)}><Pencil aria-hidden="true" /> Edit</button>
            <button type="button" onClick={() => showToast("Change Shift is available in Shift & Roster.")}><CalendarDays aria-hidden="true" /> Change Shift</button>
            <button type="button" className="danger" onClick={() => showToast("Deactivate requires confirmation in Staff List.")}><UserX aria-hidden="true" /> Deactivate</button>
          </div>
        </section>
      </div>

      <div className="st-grid-row">
        {/* Performance ------------------------------------------------- */}
        <section className="st-card">
          <header className="st-card-head">
            <h2><BarChart3 aria-hidden="true" /> Staff Performance <small>(This Month)</small></h2>
            <button type="button" className="st-link" onClick={() => showToast("Full report is in the Performance tab.")}>View Report <ArrowRight aria-hidden="true" /></button>
          </header>
          <div className="st-performance">
            {topPerformers.map((member, index) => (
              <button type="button" className="st-perf-row" key={member.id} onClick={() => selectPerson(member.id)}>
                <span className={`st-rank r${index + 1}`}>{index + 1}</span>
                {avatarUrl(member) ? <img src={avatarUrl(member)!} alt="" /> : <span className="st-avatar-fallback">{member.name[0]}</span>}
                <span className="st-perf-name"><strong>{member.name}</strong><small>{member.role}</small></span>
                <span className="st-perf-value">₹{member.revenue.toLocaleString("en-IN")}</span>
                <span className="st-perf-value">{member.services}</span>
                <span className="st-rating"><Star aria-hidden="true" /> {member.rating}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Attendance trend -------------------------------------------- */}
        <section className="st-card">
          <header className="st-card-head">
            <h2><BarChart3 aria-hidden="true" /> Attendance Trend</h2>
            <label className="st-select">
              <select aria-label="Attendance period" defaultValue="Last 30 Days">
                <option>Last 30 Days</option><option>Last 7 Days</option><option>Last 90 Days</option>
              </select>
            </label>
          </header>
          <div className="st-chart">
            <svg viewBox="0 0 472 185" role="img" aria-label="Attendance trend ending at 94.4% on 15 December" preserveAspectRatio="none">
              {[100, 95, 90, 85, 80].map((value, index) => {
                const y = 10 + index * 34;
                return (
                  <g key={value}>
                    <line x1="34" x2="470" y1={y} y2={y} className="st-grid-line" />
                    <text x="0" y={y + 4} className="st-axis-label">{value}%</text>
                  </g>
                );
              })}
              <path className="st-chart-area" d="M34,90 L92,68 L150,86 L208,58 L266,55 L324,40 L382,32 L470,54 L470,174 L34,174 Z" />
              <polyline className="st-chart-line" points="34,90 92,68 150,86 208,58 266,55 324,40 382,32 470,54" />
              <circle className="st-chart-dot" cx="470" cy="54" r="4" />
            </svg>
            <span className="st-chart-tip">94.4%<small>(15 Dec)</small></span>
            <div className="st-chart-axis">
              <span>15 Nov</span><span>20 Nov</span><span>25 Nov</span><span>30 Nov</span><span>5 Dec</span><span>10 Dec</span><span>15 Dec</span>
            </div>
          </div>
        </section>

        {/* Quick actions ------------------------------------------------ */}
        <section className="st-card">
          <header className="st-card-head"><h2>Quick Actions</h2></header>
          <div className="st-quick">
            {QUICK_ACTIONS.map(({ label, icon: Icon }) => (
              <button type="button" key={label} onClick={() => showToast(`${label} opened in demo mode.`)}>
                <Icon aria-hidden="true" /><span>{label}</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {modalOpen && (
        <AddStaffModal
          defaultEmployeeId={codeFor(Math.max(0, ...staff.map((member) => member.id)) + 1)}
          roles={["Stylist", "Colourist", "Therapist", "Facialist", "Barber", "Receptionist", "Manager", "Assistant"]}
          services={serviceOptions}
          shifts={SHIFTS}
          onClose={() => setModalOpen(false)}
          onSave={addNewStaff}
        />
      )}

      {toast && <div className="st-toast" role="status">{toast}</div>}
    </div>
  );
}

export default StaffOverviewPage;
