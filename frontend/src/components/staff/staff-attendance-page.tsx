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
  Pencil,
  Search,
  UserX,
  Users,
} from "lucide-react";
import { StaffPageHeader } from "./staff-subnav";
import {
  avatarUrl,
  buildStaff,
  codeFor,
  SHIFTS,
  STATUS_LABELS,
  STORAGE_KEY,
  type StaffMember,
} from "./staff-overview-page";
import "../../styles/staff-attendance.css";

interface LogEntry {
  state: number;
  start: string;
  end: string;
  note: string;
}

type Logs = Record<string, Record<string, LogEntry>>;

const LOG_KEY = "salondesk.attendance.v1";
const BASE_DATE = "2026-12-15";
const ROWS_OPTIONS = [8, 12, 24];
const VIEWS = ["Daily Attendance", "Attendance Report", "Leave Requests", "Attendance Settings"] as const;
type AttendanceView = (typeof VIEWS)[number];

const SAMPLE: Array<[number, string, string, string]> = [
  [0, "09:00 AM", "06:02 PM", ""],
  [0, "09:05 AM", "06:00 PM", ""],
  [1, "10:12 AM", "07:05 PM", "Traffic delay"],
  [0, "09:00 AM", "06:01 PM", ""],
  [0, "09:00 AM", "06:00 PM", ""],
  [0, "10:00 AM", "06:45 PM", ""],
  [3, "", "", ""],
  [2, "", "", "Annual Leave"],
];

function buildLogs(staff: StaffMember[]): Logs {
  const entries: Record<string, LogEntry> = {};
  staff.forEach((member, index) => {
    const [state, start, end, note] = SAMPLE[index]
      ?? (index === 9 ? [1, "10:20 AM", "07:10 PM", "Late arrival"] : index === 10 ? [3, "", "", ""] : [0, "09:15 AM", "06:10 PM", ""]);
    entries[String(member.id)] = { state, start, end, note };
  });
  return { [BASE_DATE]: entries };
}

function dateStamp(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function shiftDate(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00`);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const EMPTY_LOG: LogEntry = { state: 0, start: "", end: "", note: "" };

function StaffAttendancePage() {
  const [staff, setStaff] = useState<StaffMember[]>(buildStaff);
  const [logs, setLogs] = useState<Logs>(() => buildLogs(buildStaff()));
  const [date, setDate] = useState(BASE_DATE);
  const [view, setView] = useState<AttendanceView>("Daily Attendance");
  const [status, setStatus] = useState("All Status");
  const [role, setRole] = useState("All Roles");
  const [shift, setShift] = useState("All Shifts");
  const [query, setQuery] = useState("");
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [sortField, setSortField] = useState<"name" | "shift" | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [markFor, setMarkFor] = useState<number | null>(null);
  const [markStatus, setMarkStatus] = useState("0");
  const [markStart, setMarkStart] = useState("");
  const [markEnd, setMarkEnd] = useState("");
  const [markNote, setMarkNote] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const storedStaff = window.localStorage.getItem(STORAGE_KEY);
        const parsedStaff = storedStaff ? (JSON.parse(storedStaff) as { staff: StaffMember[] }) : null;
        const storedLogs = window.localStorage.getItem(LOG_KEY);
        const parsedLogs = storedLogs ? (JSON.parse(storedLogs) as Logs) : null;
        if (active && parsedStaff?.staff?.length) setStaff(parsedStaff.staff);
        if (active && parsedLogs) setLogs(parsedLogs);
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

  function persistLogs(next: Logs) {
    setLogs(next);
    try { window.localStorage.setItem(LOG_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }

  function logFor(member: StaffMember): LogEntry {
    return logs[date]?.[String(member.id)] ?? { ...EMPTY_LOG, state: member.status };
  }

  const counts = useMemo(() => {
    const entries = staff.map(logFor);
    return {
      onTime: entries.filter((entry) => entry.state === 0).length,
      late: entries.filter((entry) => entry.state === 1).length,
      leave: entries.filter((entry) => entry.state === 2).length,
      absent: entries.filter((entry) => entry.state === 3).length,
    };
  }, [staff, logs, date]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = staff.filter((member) => {
      const entry = logFor(member);
      return (status === "All Status" || STATUS_LABELS[entry.state] === status) &&
        (role === "All Roles" || member.role === role) &&
        (shift === "All Shifts" || SHIFTS[member.shift] === shift) &&
        (!q || `${member.name} ${codeFor(member.id)}`.toLowerCase().includes(q));
    });
    if (!sortField) return list;
    return [...list].sort((a, b) => {
      const av = sortField === "name" ? a.name.toLowerCase() : a.shift;
      const bv = sortField === "name" ? b.name.toLowerCase() : b.shift;
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [staff, logs, date, status, role, shift, query, sortField, sortAsc]); // eslint-disable-line react-hooks/exhaustive-deps

  const roles = useMemo(() => [...new Set(staff.map((member) => member.role))].sort(), [staff]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const allChecked = paged.length > 0 && paged.every((member) => checked.has(member.id));

  function openMark(member: StaffMember) {
    const entry = logFor(member);
    setMarkFor(member.id);
    setMarkStatus(String(entry.state));
    setMarkStart(entry.start);
    setMarkEnd(entry.end);
    setMarkNote(entry.note);
  }

  function saveMark(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (markFor === null) return;
    const ids = checked.size ? [...checked] : [markFor];
    const dayLogs = { ...(logs[date] ?? {}) };
    ids.forEach((id) => {
      dayLogs[String(id)] = { state: Number(markStatus), start: markStart, end: markEnd, note: markNote };
    });
    persistLogs({ ...logs, [date]: dayLogs });
    setMarkFor(null);
    setChecked(new Set());
    showToast(`Attendance saved for ${ids.length} staff member${ids.length === 1 ? "" : "s"}.`);
  }

  function exportAttendance() {
    const csv = ["Name,Employee ID,Role,Shift,Check In,Check Out,Work Hours,Status,Remarks", ...filtered.map((member) => {
      const entry = logFor(member);
      return [member.name, codeFor(member.id), member.role, SHIFTS[member.shift], entry.start || "—", entry.end || "—", "—", STATUS_LABELS[entry.state], entry.note || "—"].join(",");
    })].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `attendance-${date}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Attendance exported.");
  }

  function toggleSort(field: "name" | "shift") {
    if (sortField === field) setSortAsc(!sortAsc);
    else { setSortField(field); setSortAsc(true); }
  }

  const metrics = [
    { label: "Today's Attendance", value: `${counts.onTime + counts.late} / ${staff.length}`, sub: "Present", icon: Users, tone: "green" },
    { label: "On Time", value: counts.onTime, icon: UserX, tone: "violet" },
    { label: "Late", value: counts.late, icon: Clock, tone: "amber" },
    { label: "On Leave", value: counts.leave, icon: CalendarDays, tone: "violet" },
    { label: "Absent", value: counts.absent, icon: UserX, tone: "red" },
  ];

  return (
    <div className="staff-page">
      <StaffPageHeader
        actions={[
          { label: "Bulk Import", icon: Download, onClick: () => showToast("Bulk import requires an attendance file.") },
          { label: "Export", icon: Download, onClick: exportAttendance },
        ]}
      />

      <div className="sa-metrics">
        {metrics.map(({ label, value, sub, icon: Icon, tone }) => (
          <div className={`sa-metric ${tone}`} key={label}>
            <span className="sa-metric-icon"><Icon aria-hidden="true" /></span>
            <span className="sa-metric-label">{label}<strong>{value}{sub && <small>{sub}</small>}</strong></span>
          </div>
        ))}
      </div>

      <div className="sa-views">
        {VIEWS.map((label) => (
          <button key={label} type="button" className={view === label ? "active" : ""} aria-pressed={view === label} onClick={() => setView(label)}>{label}</button>
        ))}
      </div>

      {view === "Daily Attendance" && (
        <section className="sa-card">
          <div className="sa-toolbar">
            <div className="sa-date-nav">
              <button type="button" aria-label="Previous day" onClick={() => { setDate(shiftDate(date, -1)); setPage(1); }}><ChevronLeft aria-hidden="true" /></button>
              <span><CalendarDays aria-hidden="true" /> {dateStamp(date)}</span>
              <button type="button" aria-label="Next day" onClick={() => { setDate(shiftDate(date, 1)); setPage(1); }}><ChevronRight aria-hidden="true" /></button>
            </div>
            <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} aria-label="Filter by status">
              <option>All Status</option>
              {STATUS_LABELS.map((label) => <option key={label}>{label}</option>)}
            </select>
            <select value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }} aria-label="Filter by role">
              <option>All Roles</option>
              {roles.map((label) => <option key={label}>{label}</option>)}
            </select>
            <select value={shift} onChange={(event) => { setShift(event.target.value); setPage(1); }} aria-label="Filter by shift">
              <option>All Shifts</option>
              {SHIFTS.map((label) => <option key={label}>{label}</option>)}
            </select>
            <label className="sa-search">
              <Search aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search staff by name or ID..." aria-label="Search staff" />
            </label>
            <button type="button" className="sa-mark" onClick={() => { const first = filtered[0]; if (first) openMark(first); }}><Pencil aria-hidden="true" /> Mark Attendance</button>
          </div>

          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th className="sa-check">
                    <input type="checkbox" checked={allChecked} onChange={() => setChecked(allChecked ? new Set() : new Set(paged.map((member) => member.id)))} aria-label="Select page" />
                  </th>
                  <th><button type="button" className="sa-sort" onClick={() => toggleSort("name")}>Staff <ArrowUpDown aria-hidden="true" /></button></th>
                  <th>Employee ID</th>
                  <th>Role</th>
                  <th><button type="button" className="sa-sort" onClick={() => toggleSort("shift")}>Shift <ArrowUpDown aria-hidden="true" /></button></th>
                  <th>Check In</th>
                  <th>Check Out</th>
                  <th>Work Hours</th>
                  <th>Status</th>
                  <th>Remarks</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((member) => {
                  const entry = logFor(member);
                  return (
                    <tr key={member.id}>
                      <td className="sa-check">
                        <input type="checkbox" checked={checked.has(member.id)} onChange={() => setChecked((prev) => {
                          const next = new Set(prev);
                          if (next.has(member.id)) next.delete(member.id);
                          else next.add(member.id);
                          return next;
                        })} aria-label={`Select ${member.name}`} />
                      </td>
                      <td>
                        <span className="sa-person">
                          {avatarUrl(member) ? <img src={avatarUrl(member)!} alt="" /> : <span className="sa-avatar-fallback">{member.name[0]}</span>}
                          <strong>{member.name}</strong>
                        </span>
                      </td>
                      <td className="sa-id">{codeFor(member.id)}</td>
                      <td><span className="sa-role">{member.role}</span></td>
                      <td>{SHIFTS[member.shift]}</td>
                      <td className={entry.start ? (entry.state === 1 ? "sa-late" : "sa-ontime") : "sa-dash"}>{entry.start || "—"}</td>
                      <td className={entry.end ? "" : "sa-dash"}>{entry.end || "—"}</td>
                      <td>{(entry.start && entry.end) ? "8h 55m" : "—"}</td>
                      <td><span className={`sa-status s${entry.state}`}>{entry.state === 2 ? <CalendarDays aria-hidden="true" /> : <i />}{STATUS_LABELS[entry.state]}{entry.state === 1 ? " (12m)" : ""}</span></td>
                      <td className="sa-remarks">{entry.note || "—"}</td>
                      <td><button type="button" className="sa-edit" aria-label={`Edit ${member.name}`} onClick={() => openMark(member)}><Pencil aria-hidden="true" /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {paged.length === 0 && <div className="sa-empty">No attendance records found.</div>}
          </div>

          <footer className="sa-footer">
            <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} staff</span>
            <div className="sa-pager">
              <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
                <button key={number} type="button" className={number === currentPage ? "active" : ""} onClick={() => setPage(number)}>{number}</button>
              ))}
              <button type="button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
            </div>
            <label className="sa-rows">Rows per page:
              <select value={rowsPerPage} onChange={(event) => { setRowsPerPage(Number(event.target.value)); setPage(1); }}>
                {ROWS_OPTIONS.map((option) => <option key={option}>{option}</option>)}
              </select>
            </label>
          </footer>
        </section>
      )}

      {view === "Attendance Report" && (
        <section className="sa-card sa-simple">
          <h2>Attendance Report</h2>
          <p>Summary for {dateStamp(date)}.</p>
          <div className="sa-report-grid">
            <div><span>Present</span><strong>{counts.onTime + counts.late}</strong></div>
            <div><span>On Time</span><strong>{counts.onTime}</strong></div>
            <div><span>Late</span><strong>{counts.late}</strong></div>
            <div><span>On Leave</span><strong>{counts.leave}</strong></div>
            <div><span>Absent</span><strong>{counts.absent}</strong></div>
          </div>
        </section>
      )}

      {view === "Leave Requests" && (
        <section className="sa-card sa-simple">
          <h2>Leave Requests</h2>
          {staff.filter((member) => logFor(member).state === 2).map((member) => (
            <div className="sa-leave-row" key={member.id}>
              <strong>{member.name}</strong><span>{member.role}</span><span>{logFor(member).note || "Leave"}</span>
            </div>
          ))}
          {counts.leave === 0 && <p>No leave requests for this date.</p>}
        </section>
      )}

      {view === "Attendance Settings" && (
        <section className="sa-card sa-simple">
          <h2>Attendance Settings</h2>
          <label className="sa-setting"><input type="checkbox" defaultChecked /> Late arrival grace period enabled (5 minutes)</label>
          <label className="sa-setting"><input type="checkbox" defaultChecked /> Require check-in and check-out times</label>
        </section>
      )}

      {markFor !== null && (
        <div className="sa-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setMarkFor(null); }}>
          <form className="sa-dialog" role="dialog" aria-modal="true" aria-labelledby="sa-mark-title" onSubmit={saveMark}>
            <header className="sa-dialog-head">
              <h2 id="sa-mark-title">Mark Attendance · {dateStamp(date)}</h2>
              <button type="button" aria-label="Close" onClick={() => setMarkFor(null)}>×</button>
            </header>
            <div className="sa-dialog-body">
              <label><span>Status</span><select value={markStatus} onChange={(event) => setMarkStatus(event.target.value)}>
                {STATUS_LABELS.map((label, index) => <option key={label} value={index}>{label}</option>)}
              </select></label>
              <label><span>Check In</span><input value={markStart} onChange={(event) => setMarkStart(event.target.value)} placeholder="09:00 AM" /></label>
              <label><span>Check Out</span><input value={markEnd} onChange={(event) => setMarkEnd(event.target.value)} placeholder="06:00 PM" /></label>
              <label><span>Remarks</span><input value={markNote} onChange={(event) => setMarkNote(event.target.value)} placeholder="Optional note" /></label>
              {checked.size > 0 && <p className="sa-hint">Applies to {checked.size} selected staff members.</p>}
            </div>
            <footer className="sa-dialog-foot">
              <button type="button" onClick={() => setMarkFor(null)}>Cancel</button>
              <button type="submit" className="primary-save">Save Attendance</button>
            </footer>
          </form>
        </div>
      )}

      {toast && <div className="sa-toast" role="status">{toast}</div>}
    </div>
  );
}

export default StaffAttendancePage;
