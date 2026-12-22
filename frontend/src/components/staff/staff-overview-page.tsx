"use client";
/* eslint-disable @next/next/no-img-element -- staff avatars come from R2 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Check,
  CircleCheck,
  Clock,
  Download,
  FileText,
  Gauge,
  HandCoins,
  Mail,
  Phone,
  Plus,
  Star,
  UserX,
  Users,
  type LucideIcon,
} from "lucide-react";
import { StaffPageHeader } from "./staff-subnav";
import AddStaffModal, { type NewStaffValues } from "./add-staff-modal";
import StaffPreviewModal from "./staff-preview-modal";
import { apiFetch } from "@/lib/auth-client";
import { SHIFTS, type ApiStaff } from "@/lib/staff";
import { avatarColor } from "@/lib/avatarColor";
import "../../styles/staff-overview.css";

type AttendanceStatus = "present" | "late" | "leave" | "absent";

interface AttendanceRecord {
  id: string;
  staffId: string;
  day: string;
  status: AttendanceStatus;
  checkIn: string | null;
  checkOut: string | null;
  notes: string | null;
}

interface PerfRecord {
  staffId: string;
  period: string;
  revenue: number;
  services: number;
  packages: number;
  score: number;
  target: number;
  rating: number;
}

const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  present: "Present",
  late: "Late",
  leave: "On Leave",
  absent: "Absent",
};
// Chip tones: s0 present, s1 late, s2 leave, s3 absent, s4 not marked.
const ATTENDANCE_TONE: Record<AttendanceStatus, number> = {
  present: 0,
  late: 1,
  leave: 2,
  absent: 3,
};

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function shiftDate(date: string, days: number): string {
  const t = new Date(`${date}T12:00:00`);
  t.setDate(t.getDate() + days);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

function dateLabel(iso: string): string {
  return new Date(`${iso}T12:00:00`)
    .toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function shortDay(iso: string): string {
  return new Date(`${iso}T12:00:00`)
    .toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function periodLabel(period: string): string {
  return new Date(`${period}-01T12:00:00`)
    .toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

/** Avatar for a staff member: R2 photo, else a coloured initial circle. */
function StaffAvatar({ member, large = false }: { member: ApiStaff; large?: boolean }) {
  if (member.photoUrl) {
    return <img src={member.photoUrl} alt="" className={large ? "large" : undefined} />;
  }
  return (
    <span
      className={`st-avatar-fallback${large ? " large" : ""}`}
      style={{ background: avatarColor(member.id), color: "#fff" }}
    >
      {member.name[0]}
    </span>
  );
}

function StaffOverviewPage() {
  const router = useRouter();
  const [staff, setStaff] = useState<ApiStaff[]>([]);
  const [todayRecords, setTodayRecords] = useState<AttendanceRecord[]>([]);
  const [rangeRecords, setRangeRecords] = useState<AttendanceRecord[]>([]);
  const [periodDays, setPeriodDays] = useState(30);
  const [perfRecords, setPerfRecords] = useState<PerfRecord[]>([]);
  const [perfPeriod, setPerfPeriod] = useState("");
  const [serviceOptions, setServiceOptions] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  // Staff + services load once. Named function + direct call: an inline
  // `void (async () => {…})()` gets dropped from the client bundle.
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await apiFetch<{ staff: ApiStaff[] }>("/api/v1/staff");
        if (active) setStaff(data.staff);
      } catch {
        if (active) showToast("Could not load staff.");
      }
      // Services power the Add Staff modal checkboxes; failure is non-fatal.
      try {
        const data = await apiFetch<{ services?: Array<{ id: string; name: string }> }>(
          "/api/v1/onboarding/status",
        );
        if (active && Array.isArray(data.services)) setServiceOptions(data.services);
      } catch { /* no services offered yet */ }
    }
    load();
    return () => { active = false; };
  }, []);

  // Today's attendance marks.
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await apiFetch<{ records: AttendanceRecord[] }>(
          `/api/v1/attendance?day=${todayIso()}`,
        );
        if (active) setTodayRecords(data.records);
      } catch { /* attendance may not be marked yet */ }
    }
    load();
    return () => { active = false; };
  }, []);

  // Attendance history for the trend chart (period selector re-fetches).
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await apiFetch<{ records: AttendanceRecord[] }>(
          `/api/v1/attendance?from=${shiftDate(todayIso(), -(periodDays - 1))}&to=${todayIso()}`,
        );
        if (active) setRangeRecords(data.records);
      } catch { /* history unavailable */ }
    }
    load();
    return () => { active = false; };
  }, [periodDays]);

  // Performance records for the current period.
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await apiFetch<{ period: string; records: PerfRecord[] }>("/api/v1/performance");
        if (active) {
          setPerfRecords(data.records);
          setPerfPeriod(data.period);
        }
      } catch { /* no performance data yet */ }
    }
    load();
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const activeStaff = useMemo(() => staff.filter((member) => member.isActive), [staff]);

  const todayByStaff = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    todayRecords.forEach((record) => map.set(record.staffId, record));
    return map;
  }, [todayRecords]);

  const todayCounts = useMemo(() => {
    const counts: Record<AttendanceStatus, number> = { present: 0, late: 0, leave: 0, absent: 0 };
    todayRecords.forEach((record) => { counts[record.status] += 1; });
    return counts;
  }, [todayRecords]);

  const weekdayToday = new Date().toLocaleDateString("en-US", { weekday: "short" });
  const onShiftToday = activeStaff.filter((member) => member.workingDays.includes(weekdayToday)).length;

  const avgAttendance = useMemo(() => {
    if (!rangeRecords.length) return null;
    const good = rangeRecords.filter(
      (record) => record.status === "present" || record.status === "late",
    ).length;
    return Math.round((good / rangeRecords.length) * 1000) / 10;
  }, [rangeRecords]);

  // Daily attendance percentage for the trend chart.
  const trend = useMemo(() => {
    const byDay = new Map<string, { total: number; good: number }>();
    for (const record of rangeRecords) {
      const entry = byDay.get(record.day) ?? { total: 0, good: 0 };
      entry.total += 1;
      if (record.status === "present" || record.status === "late") entry.good += 1;
      byDay.set(record.day, entry);
    }
    return [...byDay.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([day, { total, good }]) => ({ day, pct: Math.round((good / total) * 1000) / 10 }));
  }, [rangeRecords]);

  const topPerformers = useMemo(
    () =>
      perfRecords
        .map((record) => ({ record, member: staff.find((m) => m.id === record.staffId) }))
        .filter((entry) => entry.member)
        .sort((a, b) => b.record.revenue - a.record.revenue)
        .slice(0, 3),
    [perfRecords, staff],
  );

  const selected = useMemo(
    () =>
      staff.find((member) => member.id === selectedId) ??
      activeStaff[0] ??
      staff[0] ??
      null,
    [staff, selectedId, activeStaff],
  );

  const METRICS: Array<{ label: string; icon: LucideIcon; tone: string; value: string; href: string }> = [
    { label: "Total Staff", icon: Users, tone: "violet", value: String(staff.length), href: "/staff/list" },
    { label: "Present", icon: CircleCheck, tone: "green", value: String(todayCounts.present), href: "/staff/attendance" },
    { label: "On Leave", icon: CalendarDays, tone: "violet", value: String(todayCounts.leave), href: "/staff/attendance" },
    { label: "Late", icon: Clock, tone: "amber", value: String(todayCounts.late), href: "/staff/attendance" },
    { label: "Absent", icon: UserX, tone: "red", value: String(todayCounts.absent), href: "/staff/attendance" },
    { label: "Today's Shifts", icon: CalendarCheck, tone: "violet", value: String(onShiftToday), href: "/staff/attendance" },
    { label: "Avg. Attendance", icon: Gauge, tone: "purple", value: avgAttendance === null ? "—" : `${avgAttendance}%`, href: "/staff/attendance" },
  ];

  const QUICK_ACTIONS: Array<{ label: string; icon: LucideIcon; href: string }> = [
    { label: "Mark Attendance", icon: CalendarCheck, href: "/staff/attendance" },
    { label: "Set Commission", icon: HandCoins, href: "/staff/commission" },
    { label: "Performance", icon: BarChart3, href: "/staff/performancea" },
    { label: "Documents", icon: FileText, href: "/staff/documents" },
    { label: "Staff List", icon: Users, href: "/staff/list" },
    { label: "Appointments", icon: CalendarDays, href: "/appointments" },
  ];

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
    setStaff((prev) => [...prev.filter((member) => member.id !== data.staff.id), data.staff]);
    setSelectedId(data.staff.id);
    setModalOpen(false);
    showToast(`${values.name} added to the team.`);
  }

  function exportList() {
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [
      ["Name", "Employee Code", "Phone", "Email", "Shift", "Working Days", "Commission", "Services", "Status"],
      ...staff.map((member) => [
        member.name, member.employeeCode, `${member.countryCode} ${member.phone}`.trim(), member.email ?? "",
        member.shift ?? "", member.workingDays.join(", "), `${member.commission}%`, member.services.length,
        member.isActive ? "Active" : "Inactive",
      ]),
    ].map((row) => row.map(quote).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "salondesk-staff.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Staff list exported.");
  }

  // Trend chart geometry (viewBox 472×185, plot area x 34..470, y 10..174).
  const chart = useMemo(() => {
    if (!trend.length) return null;
    const pcts = trend.map((point) => point.pct);
    const yMax = 100;
    const yMin = Math.max(0, Math.floor(Math.min(...pcts) / 5) * 5 - 5);
    const span = Math.max(yMax - yMin, 1);
    const xFor = (index: number) => (trend.length === 1 ? 470 : 34 + (index / (trend.length - 1)) * (470 - 34));
    const yFor = (pct: number) => 174 - ((pct - yMin) / span) * (174 - 10);
    const points = trend.map((point, index) => `${xFor(index)},${yFor(point.pct)}`).join(" ");
    const area = `M${xFor(0)},174 L${points.split(" ").join(" L")} L${xFor(trend.length - 1)},174 Z`;
    const gridValues = Array.from({ length: 5 }, (_, i) => Math.round(yMin + (span / 4) * i));
    const last = trend[trend.length - 1];
    return {
      points,
      area,
      gridValues,
      yFor,
      lastX: xFor(trend.length - 1),
      lastY: yFor(last.pct),
      last,
      firstLabel: shortDay(trend[0].day),
      midLabel: shortDay(trend[Math.floor(trend.length / 2)].day),
      lastLabel: shortDay(last.day),
    };
  }, [trend]);

  return (
    <div className="staff-page">
      <StaffPageHeader
        actions={[
          { label: "Add Staff", icon: Plus, primary: true, onClick: () => setModalOpen(true) },
          { label: "Export", icon: Download, onClick: exportList },
        ]}
      />

      <div className="st-metrics">
        {METRICS.map(({ label, icon: Icon, tone, value, href }) => (
          <button type="button" className={`st-metric ${tone}`} key={label} onClick={() => router.push(href)}>
            <span className="st-metric-icon"><Icon aria-hidden="true" /></span>
            <span className="st-metric-label">{label}</span>
            <strong>{value}</strong>
          </button>
        ))}
      </div>

      <div className="st-grid-row">
        {/* Attendance -------------------------------------------------- */}
        <section className="st-card">
          <header className="st-card-head">
            <h2><Users aria-hidden="true" /> Today&apos;s Attendance ({activeStaff.length})</h2>
            <button type="button" className="st-link" onClick={() => router.push("/staff/attendance")}>
              Mark / View Full <ArrowRight aria-hidden="true" />
            </button>
          </header>
          <div className="st-table-wrap">
            <table className="st-table">
              <thead><tr><th>Staff Name</th><th>Shift</th><th>Status</th></tr></thead>
              <tbody>
                {activeStaff.length === 0 && (
                  <tr><td colSpan={3} className="st-muted" style={{ textAlign: "center" }}>No active staff yet.</td></tr>
                )}
                {activeStaff.map((member) => {
                  const record = todayByStaff.get(member.id);
                  return (
                    <tr key={member.id} onClick={() => setSelectedId(member.id)} style={{ cursor: "pointer" }}>
                      <td>
                        <span className="st-person">
                          <StaffAvatar member={member} />
                          <span>{member.name}</span>
                        </span>
                      </td>
                      <td className="st-muted">{member.shift ?? "—"}</td>
                      <td>
                        {record ? (
                          <span className={`st-status s${ATTENDANCE_TONE[record.status]}`}>
                            {record.status === "present" && <Check aria-hidden="true" />}
                            {record.status === "late" && <Clock aria-hidden="true" />}
                            {record.status === "leave" && <CalendarDays aria-hidden="true" />}
                            {record.status === "absent" && <UserX aria-hidden="true" />}
                            {ATTENDANCE_LABELS[record.status]}
                            {record.status === "late" && record.checkIn ? ` (${record.checkIn})` : ""}
                          </span>
                        ) : (
                          <span className="st-status s4">Not marked</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Profile ----------------------------------------------------- */}
        <section className="st-card">
          <header className="st-card-head">
            <h2>Staff Profile</h2>
            {selected && (
              <button type="button" className="st-link" onClick={() => setPreviewOpen(true)}>
                View Full Profile <ArrowRight aria-hidden="true" />
              </button>
            )}
          </header>
          {!selected ? (
            <p className="st-muted">Add a staff member to see their profile here.</p>
          ) : (
            <>
              <div className="st-profile-id">
                <StaffAvatar member={selected} large />
                <div><strong>{selected.name}</strong></div>
                <span className={`st-status s${selected.isActive ? 0 : 3}`}>{selected.isActive ? "Active" : "Inactive"}</span>
              </div>
              <div className="st-contacts">
                <span><Phone aria-hidden="true" /> {`${selected.countryCode} ${selected.phone}`.trim() || "—"}</span>
                <span><Mail aria-hidden="true" /> {selected.email || "—"}</span>
              </div>
              <dl className="st-profile-list">
                <div><dt>Employee ID</dt><dd>{selected.employeeCode}</dd></div>
                <div><dt>Joining Date</dt><dd>{selected.joiningDate ? dateLabel(selected.joiningDate) : "—"}</dd></div>
                <div><dt>Shift</dt><dd>{selected.shift ?? "—"}</dd></div>
                <div><dt>Working Days</dt><dd>{selected.workingDays.length ? selected.workingDays.join(", ") : "—"}</dd></div>
                <div><dt>Commission</dt><dd>{selected.commission}%</dd></div>
                <div><dt>Services</dt><dd>{selected.services.length}</dd></div>
              </dl>
              <div className="st-profile-actions">
                <button type="button" onClick={() => router.push("/staff/list")}>
                  <Users aria-hidden="true" /> Manage in Staff List
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      <div className="st-grid-row">
        {/* Performance ------------------------------------------------- */}
        <section className="st-card">
          <header className="st-card-head">
            <h2><BarChart3 aria-hidden="true" /> Staff Performance <small>({perfPeriod ? periodLabel(perfPeriod) : "This Month"})</small></h2>
            <button type="button" className="st-link" onClick={() => router.push("/staff/performancea")}>
              View Report <ArrowRight aria-hidden="true" />
            </button>
          </header>
          <div className="st-performance">
            {topPerformers.length === 0 && (
              <p className="st-muted" style={{ padding: "0.5em 0" }}>No performance records for this period yet.</p>
            )}
            {topPerformers.map(({ record, member }, index) => (
              <button type="button" className="st-perf-row" key={record.staffId} onClick={() => setSelectedId(member!.id)}>
                <span className={`st-rank r${index + 1}`}>{index + 1}</span>
                <StaffAvatar member={member!} />
                <span className="st-perf-name"><strong>{member!.name}</strong></span>
                <span className="st-perf-value">₹{record.revenue.toLocaleString("en-IN")}</span>
                <span className="st-perf-value">{record.services}</span>
                <span className="st-rating"><Star aria-hidden="true" /> {record.rating}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Attendance trend -------------------------------------------- */}
        <section className="st-card">
          <header className="st-card-head">
            <h2><BarChart3 aria-hidden="true" /> Attendance Trend</h2>
            <label className="st-select">
              <select
                aria-label="Attendance period"
                value={periodDays}
                onChange={(event) => setPeriodDays(Number(event.target.value))}
              >
                <option value={7}>Last 7 Days</option>
                <option value={30}>Last 30 Days</option>
                <option value={90}>Last 90 Days</option>
              </select>
            </label>
          </header>
          {chart ? (
            <div className="st-chart">
              <svg viewBox="0 0 472 185" role="img" aria-label={`Attendance trend, latest ${chart.last.pct}%`} preserveAspectRatio="none">
                {chart.gridValues.map((value, index) => {
                  const y = chart.yFor(value);
                  return (
                    <g key={value + index}>
                      <line x1="34" x2="470" y1={y} y2={y} className="st-grid-line" />
                      <text x="0" y={y + 4} className="st-axis-label">{value}%</text>
                    </g>
                  );
                })}
                <path className="st-chart-area" d={chart.area} />
                <polyline className="st-chart-line" points={chart.points} />
                <circle className="st-chart-dot" cx={chart.lastX} cy={chart.lastY} r="4" />
              </svg>
              <span className="st-chart-tip">{chart.last.pct}%<small>({chart.lastLabel})</small></span>
              <div className="st-chart-axis">
                <span>{chart.firstLabel}</span><span>{chart.midLabel}</span><span>{chart.lastLabel}</span>
              </div>
            </div>
          ) : (
            <p className="st-muted" style={{ padding: "1.5em 0.5em", textAlign: "center" }}>
              No attendance records in this period yet.
            </p>
          )}
        </section>

        {/* Quick actions ------------------------------------------------ */}
        <section className="st-card">
          <header className="st-card-head"><h2>Quick Actions</h2></header>
          <div className="st-quick">
            {QUICK_ACTIONS.map(({ label, icon: Icon, href }) => (
              <button type="button" key={label} onClick={() => router.push(href)}>
                <Icon aria-hidden="true" /><span>{label}</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {modalOpen && (
        <AddStaffModal
          defaultEmployeeId={`STF-${String(staff.reduce((max, member) => Math.max(max, Number(member.employeeCode.replace(/\D/g, "")) || 0), 0) + 1).padStart(3, "0")}`}
          services={serviceOptions}
          shifts={SHIFTS}
          onClose={() => setModalOpen(false)}
          onSave={addNewStaff}
        />
      )}

      {previewOpen && selected && (
        <StaffPreviewModal
          member={selected}
          services={serviceOptions}
          onClose={() => setPreviewOpen(false)}
          onEdit={() => { setPreviewOpen(false); router.push("/staff/list"); }}
        />
      )}

      {toast && <div className="st-toast" role="status">{toast}</div>}
    </div>
  );
}

export default StaffOverviewPage;