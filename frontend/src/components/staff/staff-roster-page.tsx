"use client";
/* eslint-disable @next/next/no-img-element -- staff avatars are static assets */

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowUpDown,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Moon,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  Users,
} from "lucide-react";
import { StaffPageHeader } from "./staff-subnav";
import {
  avatarUrl,
  buildStaff,
  codeFor,
  STORAGE_KEY,
  type StaffMember,
} from "./staff-overview-page";
import "../../styles/staff-roster.css";

interface ShiftType {
  id: string;
  name: string;
  tag: string;
  start: string;
  end: string;
  active: boolean;
  icon: "sun" | "moon" | "clock";
}

interface Rules {
  breakDuration: number;
  checkInGrace: number;
  checkOutGrace: number;
  overtimeAfter: number;
  autoAssign: boolean;
}

interface RosterState {
  shifts: ShiftType[];
  rules: Rules;
  plans: Record<string, string>;
}

const ROSTER_KEY = "salondesk.roster.v1";
const BASE_DATE = "2026-12-15";

const DEFAULT_STATE: RosterState = {
  shifts: [
    { id: "M", name: "Morning Shift", tag: "M", start: "09:00", end: "17:00", active: true, icon: "sun" },
    { id: "E", name: "Evening Shift", tag: "E", start: "14:00", end: "22:00", active: true, icon: "sun" },
    { id: "F", name: "Full Day", tag: "F", start: "09:00", end: "18:00", active: true, icon: "moon" },
  ],
  rules: { breakDuration: 60, checkInGrace: 10, checkOutGrace: 10, overtimeAfter: 9, autoAssign: true },
  plans: {},
};

const PATTERNS = ["MEMMFO", "EMMMEF", "MMEMMF", "FMMEMM", "MEMEMF", "EMM MFM".replace(" ", ""), "MEMMEM", "EEMMME"];

function isoDate(offset: number): string {
  const date = new Date(`${BASE_DATE}T12:00:00`);
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function shortDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

function dayName(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "short" });
}

function StaffRosterPage() {
  const [staff, setStaff] = useState<StaffMember[]>(buildStaff);
  const [state, setState] = useState<RosterState>(DEFAULT_STATE);
  const [view, setView] = useState<"Day" | "Week" | "Month">("Week");
  const [offset, setOffset] = useState(0);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [sortBy, setSortBy] = useState<"name" | "shift" | null>(null);
  const [editShift, setEditShift] = useState<ShiftType | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const storedStaff = window.localStorage.getItem(STORAGE_KEY);
        const parsedStaff = storedStaff ? (JSON.parse(storedStaff) as { staff: StaffMember[] }) : null;
        const storedRoster = window.localStorage.getItem(ROSTER_KEY);
        const parsedRoster = storedRoster ? (JSON.parse(storedRoster) as RosterState) : null;
        if (active && parsedStaff?.staff?.length) setStaff(parsedStaff.staff);
        if (active && parsedRoster?.shifts?.length) setState(parsedRoster);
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

  function persist(next: RosterState) {
    setState(next);
    try { window.localStorage.setItem(ROSTER_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }

  const dates = useMemo(() => {
    const count = view === "Day" ? 1 : view === "Week" ? 7 : 30;
    const start = view === "Month" ? 0 : offset * (view === "Week" ? 7 : 1);
    return Array.from({ length: count }, (_, index) => isoDate(start + index));
  }, [view, offset]);

  const listedStaff = useMemo(() => {
    const list = [...staff];
    if (sortBy === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === "shift") list.sort((a, b) => a.shift - b.shift);
    return list;
  }, [staff, sortBy]);

  function planFor(memberId: number): string {
    return state.plans[String(memberId)] ?? PATTERNS[(memberId - 1) % PATTERNS.length];
  }

  function setCell(memberId: number, index: number) {
    const tags = [...state.shifts.map((shift) => shift.tag), "O"];
    const plan = planFor(memberId).padEnd(7, "M").split("");
    const current = tags.indexOf(plan[index % plan.length]);
    plan[index % plan.length] = tags[(current + 1) % tags.length];
    persist({ ...state, plans: { ...state.plans, [String(memberId)]: plan.join("") } });
    showToast("Shift updated in roster.");
  }

  function autoGenerate() {
    const plans = { ...state.plans };
    staff.forEach((member, index) => { plans[String(member.id)] = PATTERNS[index % PATTERNS.length]; });
    persist({ ...state, plans });
    showToast("Roster auto-generated.");
  }

  function exportRoster() {
    const csv = ["Date,Staff,Employee ID,Shift", ...dates.flatMap((date, index) =>
      staff.map((member) => [date, member.name, codeFor(member.id), planFor(member.id).padEnd(7, "M")[index % 7] ?? "O"].join(","))
    )].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `roster-${dates[0]}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Roster exported.");
  }

  function saveShift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editShift) return;
    const exists = state.shifts.some((shift) => shift.id === editShift.id);
    const shifts = exists
      ? state.shifts.map((shift) => (shift.id === editShift.id ? editShift : shift))
      : [...state.shifts, editShift];
    persist({ ...state, shifts });
    setEditShift(null);
    showToast("Shift saved.");
  }

  function updateRule(key: keyof Rules, value: number | boolean) {
    persist({ ...state, rules: { ...state.rules, [key]: value } });
  }

  const assigned = staff.length;
  const unassigned = 0;
  const rangeLabel = view === "Month"
    ? new Date(`${dates[0]}T12:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
    : `${shortDate(dates[0])} – ${shortDate(dates[dates.length - 1])} ${new Date(`${dates[dates.length - 1]}T12:00:00`).getFullYear()}`;

  return (
    <div className="staff-page">
      <StaffPageHeader
        actions={[
          { label: "Create Shift", icon: Plus, primary: true, onClick: () => setEditShift({ id: `S${state.shifts.length + 1}`, name: "", tag: "S", start: "09:00", end: "17:00", active: true, icon: "clock" }) },
          { label: "More Actions", icon: MoreHorizontal, onClick: () => showToast("More roster actions are available in settings.") },
        ]}
      />

      <div className="sr-metrics">
        <div className="sr-metric"><span className="sr-metric-icon"><CalendarDays aria-hidden="true" /></span><span>Total Shifts<strong>{state.shifts.filter((shift) => shift.active).length}</strong></span></div>
        <div className="sr-metric"><span className="sr-metric-icon"><Users aria-hidden="true" /></span><span>Assigned Staff<strong>{assigned}</strong></span></div>
        <div className="sr-metric coverage"><span className="sr-metric-icon"><CalendarDays aria-hidden="true" /></span><span>Roster Coverage<strong>100%</strong></span></div>
        <div className="sr-metric absent"><span className="sr-metric-icon"><Clock aria-hidden="true" /></span><span>Unassigned Slots<strong>{unassigned}</strong></span></div>
      </div>

      <div className="sr-layout">
        {/* Shift management + rules ------------------------------------ */}
        <div className="sr-side">
          <section className="sr-card">
            <header className="sr-card-head">
              <h2><Settings aria-hidden="true" /> Shift Management</h2>
              <button type="button" className="sr-link" onClick={() => setEditShift({ id: `S${state.shifts.length + 1}`, name: "", tag: "S", start: "09:00", end: "17:00", active: true, icon: "clock" })}><Plus aria-hidden="true" /> Add Shift</button>
            </header>
            <div className="sr-shift-list">
              {state.shifts.map((shift) => (
                <div className="sr-shift" key={shift.id}>
                  <span className={`sr-shift-icon ${shift.icon}`}>
                    {shift.icon === "moon" ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
                  </span>
                  <div className="sr-shift-info">
                    <strong>{shift.name}</strong>
                    <small>{shift.start} – {shift.end} ({shift.tag === "F" ? "9" : "8"} hrs)</small>
                  </div>
                  <span className="sr-active">{shift.active ? "Active" : "Inactive"}</span>
                  <button type="button" aria-label={`Edit ${shift.name}`} onClick={() => setEditShift(shift)}><span className="sr-pencil">✎</span></button>
                  <button type="button" aria-label={`Options for ${shift.name}`} onClick={() => showToast(`Options for ${shift.name}`)}><MoreHorizontal aria-hidden="true" /></button>
                </div>
              ))}
            </div>
          </section>

          <section className="sr-card">
            <header className="sr-card-head"><h2><Settings aria-hidden="true" /> Shift Rules</h2></header>
            <div className="sr-rules">
              <label><span>Break Duration</span><input type="number" min="0" value={state.rules.breakDuration} onChange={(event) => updateRule("breakDuration", Number(event.target.value))} /><b>minutes</b></label>
              <label><span>Grace Period (Check-in)</span><input type="number" min="0" value={state.rules.checkInGrace} onChange={(event) => updateRule("checkInGrace", Number(event.target.value))} /><b>minutes</b></label>
              <label><span>Grace Period (Check-out)</span><input type="number" min="0" value={state.rules.checkOutGrace} onChange={(event) => updateRule("checkOutGrace", Number(event.target.value))} /><b>minutes</b></label>
              <label><span>Overtime After</span><input type="number" min="0" value={state.rules.overtimeAfter} onChange={(event) => updateRule("overtimeAfter", Number(event.target.value))} /><b>hours</b></label>
              <label className="sr-toggle-row"><span>Auto Assign (Suggested)</span><button type="button" role="switch" aria-checked={state.rules.autoAssign} className={`sr-switch ${state.rules.autoAssign ? "on" : ""}`} onClick={() => updateRule("autoAssign", !state.rules.autoAssign)}><span /></button></label>
            </div>
          </section>
        </div>

        {/* Roster ------------------------------------------------------ */}
        <section className="sr-card sr-roster">
          <header className="sr-card-head">
            <h2><CalendarDays aria-hidden="true" /> Staff Roster ({view === "Week" ? "Weekly" : view === "Day" ? "Daily" : "Monthly"} Schedule)</h2>
            <div className="sr-roster-controls">
              <div className="sr-view-toggle">
                {(["Day", "Week", "Month"] as const).map((option) => (
                  <button key={option} type="button" className={view === option ? "active" : ""} onClick={() => setView(option)}>{option}</button>
                ))}
              </div>
              <div className="sr-week-nav">
                <button type="button" aria-label="Previous" onClick={() => setOffset(offset - 1)}><ChevronLeft aria-hidden="true" /></button>
                <strong>{rangeLabel}</strong>
                <button type="button" aria-label="Next" onClick={() => setOffset(offset + 1)}><ChevronRight aria-hidden="true" /></button>
              </div>
            </div>
          </header>

          <div className="sr-table-wrap">
            <table className="sr-table" style={{ gridTemplateColumns: `minmax(11em, 1.4fr) repeat(${dates.length}, minmax(${view === "Month" ? "3.2em" : "5.5em"}, 1fr))` }}>
              <thead>
                <tr>
                  <th>
                    <span className="sr-staff-head">
                      <input type="checkbox" checked={checked.size === staff.length && staff.length > 0} onChange={() => setChecked(checked.size === staff.length ? new Set() : new Set(staff.map((member) => member.id)))} aria-label="Select all staff" />
                      Staff ({staff.length})
                      <button type="button" className="sr-sort" aria-label="Sort staff" onClick={() => setSortBy(sortBy === "name" ? null : "name")}><ArrowUpDown aria-hidden="true" /></button>
                    </span>
                  </th>
                  {dates.map((date) => (
                    <th key={date}>{dayName(date)}<br />{shortDate(date)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {listedStaff.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <span className="sr-staff">
                        <input type="checkbox" checked={checked.has(member.id)} onChange={() => setChecked((prev) => {
                          const next = new Set(prev);
                          if (next.has(member.id)) next.delete(member.id);
                          else next.add(member.id);
                          return next;
                        })} aria-label={`Select ${member.name}`} />
                        {avatarUrl(member) && <img src={avatarUrl(member)!} alt="" />}
                        <span><strong>{member.name}</strong><small>{member.role}</small></span>
                      </span>
                    </td>
                    {dates.map((date, index) => {
                      const tag = planFor(member.id).padEnd(7, "M")[index % 7] ?? "O";
                      const shift = state.shifts.find((item) => item.tag === tag);
                      return (
                        <td key={date}>
                          <button type="button" className={`sr-cell ${tag === "O" ? "off" : tag.toLowerCase()}`} onClick={() => setCell(member.id, index)} aria-label={`${member.name} ${shortDate(date)} ${tag}`}>
                            {tag !== "O" && <strong>{tag}</strong>}
                            <small>{shift ? `${shift.start} – ${shift.end}` : "Off"}</small>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <footer className="sr-roster-foot">
            <div className="sr-legend">
              {state.shifts.map((shift) => (
                <span key={shift.id}><i className={shift.tag.toLowerCase()}>{shift.tag}</i> {shift.name.replace(" Shift", "")} ({shift.start} – {shift.end})</span>
              ))}
              <span><i className="off">Off</i> Day Off</span>
            </div>
            <div className="sr-foot-actions">
              <button type="button" onClick={autoGenerate}><RefreshCw aria-hidden="true" /> Auto Generate</button>
              <button type="button" onClick={exportRoster}><Download aria-hidden="true" /> Export</button>
            </div>
          </footer>
        </section>
      </div>

      {editShift && (
        <div className="sr-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditShift(null); }}>
          <form className="sr-dialog" role="dialog" aria-modal="true" aria-labelledby="sr-shift-title" onSubmit={saveShift}>
            <header className="sr-dialog-head">
              <h2 id="sr-shift-title">{state.shifts.some((shift) => shift.id === editShift.id) ? "Edit Shift" : "Create Shift"}</h2>
              <button type="button" aria-label="Close" onClick={() => setEditShift(null)}>×</button>
            </header>
            <div className="sr-dialog-body">
              <label><span>Shift name</span><input value={editShift.name} onChange={(event) => setEditShift({ ...editShift, name: event.target.value })} required placeholder="e.g. Morning Shift" /></label>
              <label><span>Tag</span><input value={editShift.tag} maxLength={2} onChange={(event) => setEditShift({ ...editShift, tag: event.target.value.toUpperCase() })} required /></label>
              <div className="sr-dialog-row">
                <label><span>Start</span><input type="time" value={editShift.start} onChange={(event) => setEditShift({ ...editShift, start: event.target.value })} /></label>
                <label><span>End</span><input type="time" value={editShift.end} onChange={(event) => setEditShift({ ...editShift, end: event.target.value })} /></label>
              </div>
              <label className="sr-dialog-check"><input type="checkbox" checked={editShift.active} onChange={(event) => setEditShift({ ...editShift, active: event.target.checked })} /> Active</label>
            </div>
            <footer className="sr-dialog-foot">
              <button type="button" onClick={() => setEditShift(null)}>Cancel</button>
              <button type="submit" className="primary-save">Save Shift</button>
            </footer>
          </form>
        </div>
      )}

      {toast && <div className="sr-toast" role="status">{toast}</div>}
    </div>
  );
}

export default StaffRosterPage;
