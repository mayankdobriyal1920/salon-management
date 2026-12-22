"use client";
/* eslint-disable @next/next/no-img-element -- staff photos come from R2 */

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowUpDown,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  Users,
  X,
} from "lucide-react";
import { StaffPageHeader } from "./staff-subnav";
import { apiFetch } from "@/lib/auth-client";
import { avatarColor } from "@/lib/avatarColor";
import type { ApiStaff } from "@/lib/staff";
import "../../styles/staff-roster.css";

interface ShiftType {
  id: string;
  name: string;
  tag: string;
  startTime: string;
  endTime: string;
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

interface Assignment {
  staffId: string;
  day: string;
  tag: string;
}

interface RosterData {
  shifts: ShiftType[];
  rules: Rules;
  assignments: Assignment[];
}

const PATTERNS = ["MEMMFO", "EMMMEF", "MMEMMF", "FMMEMM", "MEMEMF", "EMEMFM", "MEMMEM", "EEMMME"];

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function isoDate(base: string, offset: number): string {
  const date = new Date(`${base}T12:00:00`);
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
  const [staff, setStaff] = useState<ApiStaff[]>([]);
  const [data, setData] = useState<RosterData>({
    shifts: [],
    rules: { breakDuration: 60, checkInGrace: 10, checkOutGrace: 10, overtimeAfter: 9, autoAssign: true },
    assignments: [],
  });
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"Day" | "Week" | "Month">("Week");
  const [offset, setOffset] = useState(0);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [sortBy, setSortBy] = useState<"name" | "shift" | null>(null);
  const [editShift, setEditShift] = useState<ShiftType | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  // Named functions + direct calls: inline `void (async () => {…})()` effects
  // get dropped from the client bundle by the bundler.
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [staffRes, rosterRes] = await Promise.all([
          apiFetch<{ staff: ApiStaff[] }>("/api/v1/staff"),
          apiFetch<RosterData>("/api/v1/roster"),
        ]);
        if (active) {
          setStaff(staffRes.staff);
          setData(rosterRes);
        }
      } catch (err) {
        if (active) showToast(err instanceof Error ? err.message : "Could not load roster.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const baseDay = useMemo(() => todayIso(), []);
  const dates = useMemo(() => {
    const count = view === "Day" ? 1 : view === "Week" ? 7 : 30;
    const start = view === "Month" ? 0 : offset * (view === "Week" ? 7 : 1);
    return Array.from({ length: count }, (_, index) => isoDate(baseDay, start + index));
  }, [view, offset, baseDay]);

  const listedStaff = useMemo(() => {
    const list = [...staff];
    if (sortBy === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === "shift") list.sort((a, b) => (a.shift ?? "").localeCompare(b.shift ?? ""));
    return list;
  }, [staff, sortBy]);

  const assignmentKey = (staffId: string, day: string) => `${staffId}|${day}`;
  const assignmentMap = useMemo(() => {
    const map = new Map<string, Assignment>();
    for (const entry of data.assignments) map.set(assignmentKey(entry.staffId, entry.day), entry);
    return map;
  }, [data.assignments]);

  const tags = useMemo(() => [...data.shifts.map((shift) => shift.tag), "O"], [data.shifts]);

  function tagFor(staffId: string, day: string): string {
    return assignmentMap.get(assignmentKey(staffId, day))?.tag ?? tags[0] ?? "O";
  }

  async function setCell(staffId: string, day: string) {
    const current = tagFor(staffId, day);
    const nextTag = tags[(tags.indexOf(current) + 1) % tags.length] ?? "O";
    try {
      const result = await apiFetch<{ saved: number; assignments: Assignment[] }>(
        "/api/v1/roster/assignments",
        {
          method: "POST",
          body: JSON.stringify({ assignments: [{ staffId, day, tag: nextTag }] }),
        },
      );
      setData((prev) => ({ ...prev, assignments: result.assignments }));
      showToast("Shift updated in roster.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update the roster.");
    }
  }

  async function saveAssignments(next: Assignment[], message: string) {
    try {
      const result = await apiFetch<{ saved: number; assignments: Assignment[] }>(
        "/api/v1/roster/assignments",
        { method: "POST", body: JSON.stringify({ assignments: next }) },
      );
      setData((prev) => ({ ...prev, assignments: result.assignments }));
      showToast(message);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save the roster.");
    }
  }

  function autoGenerate() {
    const activeTags = data.shifts.filter((shift) => shift.active).map((shift) => shift.tag);
    const pool = activeTags.length ? activeTags : PATTERNS.join("").split("");
    const next: Assignment[] = [];
    staff.forEach((member, memberIndex) => {
      dates.forEach((day, dayIndex) => {
        next.push({
          staffId: member.id,
          day,
          tag: pool[(dayIndex + memberIndex) % pool.length] ?? "O",
        });
      });
    });
    saveAssignments(next, "Roster auto-generated.");
  }

  function exportRoster() {
    const rows = dates.flatMap((date) => staff.map((member) => {
      const tag = tagFor(member.id, date);
      const shift = data.shifts.find((item) => item.tag === tag);
      return [date, member.name, member.employeeCode, shift?.name ?? "Day Off"].join(",");
    }));
    const url = URL.createObjectURL(new Blob([["Date,Staff,Employee ID,Shift", ...rows].join("\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `roster-${dates[0]}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Roster exported.");
  }

  function newShift() {
    setEditShift({
      id: "",
      name: "",
      tag: "S",
      startTime: "09:00",
      endTime: "17:00",
      active: true,
      icon: "clock",
    });
  }

  async function saveShift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editShift) return;
    const body = JSON.stringify({
      name: editShift.name,
      tag: editShift.tag,
      startTime: editShift.startTime,
      endTime: editShift.endTime,
      active: editShift.active,
      icon: editShift.icon,
    });
    try {
      if (editShift.id) {
        const result = await apiFetch<{ shift: ShiftType }>(
          `/api/v1/roster/shifts/${editShift.id}`,
          { method: "PATCH", body },
        );
        setData((prev) => ({ ...prev, shifts: prev.shifts.map((shift) => (shift.id === result.shift.id ? result.shift : shift)) }));
        showToast("Shift updated.");
      } else {
        const result = await apiFetch<{ shift: ShiftType }>("/api/v1/roster/shifts", {
          method: "POST", body,
        });
        setData((prev) => ({ ...prev, shifts: [...prev.shifts, result.shift] }));
        showToast("Shift created.");
      }
      setEditShift(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save the shift.");
    }
  }

  async function updateRules(key: keyof Rules, value: number | boolean) {
    const next = { ...data.rules, [key]: value };
    setData((prev) => ({ ...prev, rules: next }));
    try {
      const result = await apiFetch<{ rules: Rules }>("/api/v1/roster/rules", {
        method: "PATCH",
        body: JSON.stringify({ [key]: value }),
      });
      setData((prev) => ({ ...prev, rules: result.rules }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save shift rules.");
    }
  }

  const assigned = staff.length;
  const rangeLabel = view === "Month"
    ? new Date(`${dates[0]}T12:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
    : `${shortDate(dates[0])} – ${shortDate(dates[dates.length - 1])} ${new Date(`${dates[dates.length - 1]}T12:00:00`).getFullYear()}`;

  return (
    <div className="staff-page">
      <StaffPageHeader
        actions={[
          { label: "Create Shift", icon: Plus, primary: true, onClick: newShift },
        ]}
      />

      <div className="sr-metrics">
        <div className="sr-metric"><span className="sr-metric-icon"><CalendarDays aria-hidden="true" /></span><span>Total Shifts<strong>{data.shifts.filter((shift) => shift.active).length}</strong></span></div>
        <div className="sr-metric"><span className="sr-metric-icon"><Users aria-hidden="true" /></span><span>Assigned Staff<strong>{assigned}</strong></span></div>
        <div className="sr-metric coverage"><span className="sr-metric-icon"><CalendarDays aria-hidden="true" /></span><span>Roster Coverage<strong>{assigned ? "100%" : "0%"}</strong></span></div>
        <div className="sr-metric absent"><span className="sr-metric-icon"><Clock aria-hidden="true" /></span><span>Unassigned Slots<strong>{staff.length * dates.length - data.assignments.filter((entry) => dates.includes(entry.day)).length}</strong></span></div>
      </div>

      <div className="sr-layout">
        {/* Shift management + rules */}
        <div className="sr-side">
          <section className="sr-card">
            <header className="sr-card-head">
              <h2><Settings aria-hidden="true" /> Shift Management</h2>
              <button type="button" className="sr-link" onClick={newShift}><Plus aria-hidden="true" /> Add Shift</button>
            </header>
            <div className="sr-shift-list">
              {data.shifts.length === 0 && <p className="sr-empty">No shifts yet — create one to build the roster.</p>}
              {data.shifts.map((shift) => (
                <div className="sr-shift" key={shift.id}>
                  <span className={`sr-shift-icon ${shift.icon}`}>
                    {shift.icon === "moon" ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
                  </span>
                  <div className="sr-shift-info">
                    <strong>{shift.name}</strong>
                    <small>{shift.startTime} – {shift.endTime}</small>
                  </div>
                  <span className="sr-active">{shift.active ? "Active" : "Inactive"}</span>
                  <button type="button" aria-label={`Edit ${shift.name}`} onClick={() => setEditShift(shift)}><span className="sr-pencil">✎</span></button>
                </div>
              ))}
            </div>
          </section>

          <section className="sr-card">
            <header className="sr-card-head"><h2><Settings aria-hidden="true" /> Shift Rules</h2></header>
            <div className="sr-rules">
              <label><span>Break Duration</span><input type="number" min="0" value={data.rules.breakDuration} onChange={(event) => updateRules("breakDuration", Number(event.target.value))} /><b>minutes</b></label>
              <label><span>Grace Period (Check-in)</span><input type="number" min="0" value={data.rules.checkInGrace} onChange={(event) => updateRules("checkInGrace", Number(event.target.value))} /><b>minutes</b></label>
              <label><span>Grace Period (Check-out)</span><input type="number" min="0" value={data.rules.checkOutGrace} onChange={(event) => updateRules("checkOutGrace", Number(event.target.value))} /><b>minutes</b></label>
              <label><span>Overtime After</span><input type="number" min="1" value={data.rules.overtimeAfter} onChange={(event) => updateRules("overtimeAfter", Number(event.target.value))} /><b>hours</b></label>
              <label className="sr-toggle-row"><span>Auto Assign (Suggested)</span><button type="button" role="switch" aria-checked={data.rules.autoAssign} className={`sr-switch ${data.rules.autoAssign ? "on" : ""}`} onClick={() => updateRules("autoAssign", !data.rules.autoAssign)}><span /></button></label>
            </div>
          </section>
        </div>

        {/* Roster */}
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
                        {member.photoUrl
                          ? <img src={member.photoUrl} alt="" />
                          : <span className="sr-avatar" style={{ backgroundColor: avatarColor(member.id) }}>{member.name[0]}</span>}
                        <span><strong>{member.name}</strong></span>
                      </span>
                    </td>
                    {dates.map((date) => {
                      const tag = tagFor(member.id, date);
                      const shift = data.shifts.find((item) => item.tag === tag);
                      return (
                        <td key={date}>
                          <button
                            type="button"
                            className={`sr-cell ${tag === "O" ? "off" : tag.toLowerCase()}`}
                            onClick={() => setCell(member.id, date)}
                            aria-label={`${member.name} ${shortDate(date)} ${tag}`}
                          >
                            {tag !== "O" && <strong>{tag}</strong>}
                            <small>{shift ? `${shift.startTime} – ${shift.endTime}` : "Off"}</small>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {staff.length === 0 && !loading && <p className="sr-empty">No staff members yet — add staff to build a roster.</p>}
          </div>

          <footer className="sr-roster-foot">
            <div className="sr-legend">
              {data.shifts.map((shift) => (
                <span key={shift.id}><i className={shift.tag.toLowerCase()}>{shift.tag}</i> {shift.name} ({shift.startTime} – {shift.endTime})</span>
              ))}
              <span><i className="off">O</i> Day Off</span>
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
              <h2 id="sr-shift-title">{editShift.id ? "Edit Shift" : "Create Shift"}</h2>
              <button type="button" aria-label="Close" onClick={() => setEditShift(null)}><X aria-hidden="true" /></button>
            </header>
            <div className="sr-dialog-body">
              <label><span>Shift name</span><input value={editShift.name} onChange={(event) => setEditShift({ ...editShift, name: event.target.value })} required placeholder="e.g. Morning Shift" /></label>
              <label><span>Tag</span><input value={editShift.tag} maxLength={2} onChange={(event) => setEditShift({ ...editShift, tag: event.target.value.toUpperCase() })} required /></label>
              <div className="sr-dialog-row">
                <label><span>Start</span><input type="time" value={editShift.startTime} onChange={(event) => setEditShift({ ...editShift, startTime: event.target.value })} /></label>
                <label><span>End</span><input type="time" value={editShift.endTime} onChange={(event) => setEditShift({ ...editShift, endTime: event.target.value })} /></label>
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