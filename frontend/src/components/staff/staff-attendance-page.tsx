"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";
/* eslint-disable @next/next/no-img-element -- staff photos come from R2 */

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowUpDown,
  CalendarCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  RefreshCw,
  Search,
  UserX,
  Users,
  X,
} from "lucide-react";
import { StaffPageHeader } from "./staff-subnav";
import { apiFetch } from "@/lib/auth-client";
import { avatarColor } from "@/lib/avatarColor";
import type { ApiStaff } from "@/lib/staff";
import "../../styles/staff-attendance.css";

/** Backend status values, in the same order as the UI labels. */
const STATUSES = ["present", "late", "leave", "absent"] as const;
const STATUS_LABELS = ["Present", "Late", "On Leave", "Absent"];
const ROWS_OPTIONS = [8, 12, 24];
const VIEWS = ["Daily Attendance", "Attendance Report", "Leave Requests", "Attendance Settings"] as const;
type AttendanceView = (typeof VIEWS)[number];

type RecordStatus = (typeof STATUSES)[number];

interface AttendanceRecord {
  id: string;
  staffId: string;
  day: string;
  status: RecordStatus;
  checkIn: string | null;
  checkOut: string | null;
  notes: string | null;
}

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function dateStamp(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
  });
}

function shiftDate(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00`);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** "09:00 AM" / "18:30" → minutes since midnight; null when unparseable. */
function parseTime(value: string | null): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i.exec(value.trim());
  if (!match) return null;
  let hours = Number(match[1]) % 12;
  if (match[3]?.toUpperCase() === "PM") hours += 12;
  return hours * 60 + Number(match[2]);
}

function workHours(start: string | null, end: string | null): string {
  const from = parseTime(start);
  const to = parseTime(end);
  if (from === null || to === null || to <= from) return "—";
  const minutes = to - from;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hours}h${rest ? ` ${rest}m` : ""}`;
}

function StaffAttendancePage() {
  const [staff, setStaff] = useState<ApiStaff[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [day, setDay] = useState(todayIso);
  const [view, setView] = useState<AttendanceView>("Daily Attendance");
  const [status, setStatus] = useState("All Status");
  const [shift, setShift] = useState("All Shifts");
  const [query, setQuery] = useState("");
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [sortField, setSortField] = useState<"name" | "shift" | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  // Ids being marked: opened from one row or from the checked-selection button.
  const [markIds, setMarkIds] = useState<string[]>([]);
  const [markStatus, setMarkStatus] = useState("0");
  const [markStart, setMarkStart] = useState("");
  const [markEnd, setMarkEnd] = useState("");
  const [markNote, setMarkNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  // Load the real staff catalog once and the day's attendance whenever the
  // date changes. Named functions + direct calls: an inline `void (async …
  // })()` gets dropped from the client bundle by the bundler.
  useEffect(() => {
    let active = true;
    async function loadStaff() {
      try {
        const data = await apiFetch<{ staff: ApiStaff[] }>("/api/v1/staff");
        if (active) setStaff(data.staff);
      } catch (err) {
        if (active) showToast(err instanceof Error ? err.message : "Could not load staff.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadStaff();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadAttendance() {
      try {
        const data = await apiFetch<{ records: AttendanceRecord[] }>(
          `/api/v1/attendance?day=${encodeURIComponent(day)}`,
        );
        if (active) setRecords(data.records);
      } catch (err) {
        if (active) showToast(err instanceof Error ? err.message : "Could not load attendance.");
      }
    }
    loadAttendance();
    return () => { active = false; };
  }, [day]);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const recordFor = useCallback(
    (member: ApiStaff): AttendanceRecord | undefined =>
      records.find((entry) => entry.staffId === member.id),
    [records],
  );

  const shiftOptions = useMemo(
    () => Array.from(new Set(staff.map((member) => member.shift).filter(Boolean))) as string[],
    [staff],
  );

  const counts = useMemo(() => {
    const stateOf = (member: ApiStaff) => STATUSES.indexOf(recordFor(member)?.status ?? "present");
    return {
      present: staff.filter((member) => stateOf(member) === 0).length,
      late: staff.filter((member) => stateOf(member) === 1).length,
      leave: staff.filter((member) => stateOf(member) === 2).length,
      absent: staff.filter((member) => stateOf(member) === 3).length,
    };
  }, [staff, recordFor]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = staff.filter((member) => {
      const entry = recordFor(member);
      const label = STATUS_LABELS[STATUSES.indexOf(entry?.status ?? "present")];
      return (status === "All Status" || label === status) &&
        (shift === "All Shifts" || member.shift === shift) &&
        (!q || `${member.name} ${member.employeeCode}`.toLowerCase().includes(q));
    });
    if (!sortField) return list;
    return [...list].sort((a, b) => {
      const av = sortField === "name" ? a.name.toLowerCase() : (a.shift ?? "");
      const bv = sortField === "name" ? b.name.toLowerCase() : (b.shift ?? "");
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [staff, recordFor, status, shift, query, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const allChecked = paged.length > 0 && paged.every((member) => checked.has(member.id));

  const markedNames = markIds
    .map((id) => staff.find((member) => member.id === id)?.name)
    .filter((name): name is string => Boolean(name));

  function openMark(ids: string[]) {
    if (ids.length === 0) return;
    setMarkIds(ids);
    const first = records.find((entry) => entry.staffId === ids[0]);
    setMarkStatus(String(STATUSES.indexOf(first?.status ?? "present")));
    setMarkStart(first?.checkIn ?? "");
    setMarkEnd(first?.checkOut ?? "");
    setMarkNote(first?.notes ?? "");
  }

  async function saveMark(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (markIds.length === 0 || saving) return;
    setSaving(true);
    try {
      const data = await apiFetch<{ saved: number; records: AttendanceRecord[] }>(
        "/api/v1/attendance",
        {
          method: "POST",
          body: JSON.stringify({
            day,
            status: STATUSES[Number(markStatus)] ?? "present",
            staffIds: markIds,
            checkIn: markStart,
            checkOut: markEnd,
            notes: markNote,
          }),
        },
      );
      setRecords(data.records);
      setMarkIds([]);
      setChecked(new Set());
      showToast(`Attendance saved for ${data.saved} staff member${data.saved === 1 ? "" : "s"}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save attendance.");
    } finally {
      setSaving(false);
    }
  }

  function exportAttendance() {
    const rows = filtered.map((member) => {
      const entry = recordFor(member);
      const label = STATUS_LABELS[STATUSES.indexOf(entry?.status ?? "present")];
      return [member.name, member.employeeCode, member.shift ?? "", entry?.checkIn ?? "—", entry?.checkOut ?? "—", workHours(entry?.checkIn ?? null, entry?.checkOut ?? null), label, entry?.notes ?? "—"].join(",");
    });
    const url = URL.createObjectURL(new Blob([["Name,Employee ID,Shift,Check In,Check Out,Work Hours,Status,Remarks", ...rows].join("\n")], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `attendance-${day}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Attendance exported.");
  }

  function toggleSort(field: "name" | "shift") {
    if (sortField === field) setSortAsc(!sortAsc);
    else { setSortField(field); setSortAsc(true); }
  }

  const metrics = [
    { label: "Today's Attendance", value: `${counts.present + counts.late} / ${staff.length}`, sub: "Present", icon: Users, tone: "green" },
    { label: "On Time", value: counts.present, icon: UserX, tone: "violet" },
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
              <button type="button" aria-label="Previous day" onClick={() => { setDay(shiftDate(day, -1)); setPage(1); }}><ChevronLeft aria-hidden="true" /></button>
              <span><CalendarDays aria-hidden="true" /> {dateStamp(day)}</span>
              <button type="button" aria-label="Next day" onClick={() => { setDay(shiftDate(day, 1)); setPage(1); }}><ChevronRight aria-hidden="true" /></button>
            </div>
            <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} aria-label="Filter by status">
              <option>All Status</option>
              {STATUS_LABELS.map((label) => <option key={label}>{label}</option>)}
            </select>
            <select value={shift} onChange={(event) => { setShift(event.target.value); setPage(1); }} aria-label="Filter by shift">
              <option>All Shifts</option>
              {shiftOptions.map((label) => <option key={label}>{label}</option>)}
            </select>
            <label className="sa-search">
              <Search aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search staff by name or ID..." aria-label="Search staff" />
            </label>
            <button
              type="button"
              className="sa-mark"
              onClick={() => openMark(checked.size ? [...checked] : filtered.length ? [filtered[0].id] : [])}
            >
              <CalendarCheck aria-hidden="true" /> Mark Attendance
            </button>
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
                  <th><button type="button" className="sa-sort" onClick={() => toggleSort("shift")}>Shift <ArrowUpDown aria-hidden="true" /></button></th>
                  <th>Check In</th>
                  <th>Check Out</th>
                  <th>Work Hours</th>
                  <th>Status</th>
                  <th>Remarks</th>
                  <th>Mark Attendance</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((member) => {
                  const entry = recordFor(member);
                  const stateIndex = STATUSES.indexOf(entry?.status ?? "present");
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
                          {member.photoUrl
                            ? <img src={member.photoUrl} alt="" />
                            : <span className="sa-avatar-fallback" aria-hidden="true" style={{ backgroundColor: avatarColor(member.id) }}>{member.name[0]}</span>}
                          <strong>{member.name}</strong>
                        </span>
                      </td>
                      <td className="sa-id">{member.employeeCode}</td>
                      <td>{member.shift || "—"}</td>
                      <td className={entry?.checkIn ? (stateIndex === 1 ? "sa-late" : "sa-ontime") : "sa-dash"}>{entry?.checkIn || "—"}</td>
                      <td className={entry?.checkOut ? "" : "sa-dash"}>{entry?.checkOut || "—"}</td>
                      <td>{workHours(entry?.checkIn ?? null, entry?.checkOut ?? null)}</td>
                      <td><span className={`sa-status s${stateIndex}`}>{stateIndex === 2 ? <CalendarDays aria-hidden="true" /> : <i />}{STATUS_LABELS[stateIndex]}</span></td>
                      <td className="sa-remarks">{entry?.notes || "—"}</td>
                      <td><button type="button" className="sa-attend" aria-label={`Mark attendance for ${member.name}`} title={`Mark attendance for ${member.name}`} onClick={() => openMark([member.id])}><CalendarCheck aria-hidden="true" /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {paged.length === 0 && (
              <div className="sa-empty">
                {loading ? <SkeletonLoader variant="table" label="Loading staff" rows={5} /> : (
                  <>
                    No attendance records found.
                    <p><button type="button" onClick={() => { setLoading(true); async function reload() { try { const data = await apiFetch<{ staff: ApiStaff[] }>("/api/v1/staff"); setStaff(data.staff); } catch { /* handled on load */ } finally { setLoading(false); } } reload(); }}><RefreshCw aria-hidden="true" /> Retry</button></p>
                  </>
                )}
              </div>
            )}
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
          <p>Summary for {dateStamp(day)}.</p>
          <div className="sa-report-grid">
            <div><span>Present</span><strong>{counts.present + counts.late}</strong></div>
            <div><span>On Time</span><strong>{counts.present}</strong></div>
            <div><span>Late</span><strong>{counts.late}</strong></div>
            <div><span>On Leave</span><strong>{counts.leave}</strong></div>
            <div><span>Absent</span><strong>{counts.absent}</strong></div>
          </div>
        </section>
      )}

      {view === "Leave Requests" && (
        <section className="sa-card sa-simple">
          <h2>Leave Requests</h2>
          {staff.filter((member) => recordFor(member)?.status === "leave").map((member) => (
            <div className="sa-leave-row" key={member.id}>
              <strong>{member.name}</strong><span>{recordFor(member)?.notes || "Leave"}</span>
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

      {markIds.length > 0 && (
        <div className="sa-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setMarkIds([]); }}>
          <form className="sa-dialog" role="dialog" aria-modal="true" aria-labelledby="sa-mark-title" onSubmit={saveMark}>
            <header className="sa-dialog-head">
              <h2 id="sa-mark-title">Mark Attendance · {dateStamp(day)}</h2>
              <button type="button" aria-label="Close" onClick={() => setMarkIds([])}><X aria-hidden="true" /></button>
            </header>
            <div className="sa-dialog-body">
              <div className="sa-mark-names">
                <span>Marking attendance for:</span>
                <strong>{markedNames.join(", ")}</strong>
              </div>
              <label><span>Status</span><select value={markStatus} onChange={(event) => setMarkStatus(event.target.value)}>
                {STATUS_LABELS.map((label, index) => <option key={label} value={index}>{label}</option>)}
              </select></label>
              <label><span>Check In</span><input value={markStart} onChange={(event) => setMarkStart(event.target.value)} placeholder="09:00 AM" /></label>
              <label><span>Check Out</span><input value={markEnd} onChange={(event) => setMarkEnd(event.target.value)} placeholder="06:00 PM" /></label>
              <label><span>Remarks</span><input value={markNote} onChange={(event) => setMarkNote(event.target.value)} placeholder="Optional note" /></label>
            </div>
            <footer className="sa-dialog-foot">
              <button type="button" onClick={() => setMarkIds([])}>Cancel</button>
              <button type="submit" className="primary-save" disabled={saving}>{saving ? "Saving…" : "Save Attendance"}</button>
            </footer>
          </form>
        </div>
      )}

      {toast && <div className="sa-toast" role="status">{toast}</div>}
    </div>
  );
}

export default StaffAttendancePage;