"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  DoorOpen,
  IndianRupee,
  Phone,
  Pencil,
  Scissors,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { AppointmentsPageHeader } from "./appointments-page-header";
import {
  AppointmentForm,
  type ResourceOption,
} from "./appointment-form";
import { apiFetch } from "@/lib/auth-client";
import type { ApiStaff } from "@/lib/staff";
import { useServicesStore } from "@/store/servicesStore";
import { useConfirmStore } from "@/store/confirmStore";
import { avatarColor } from "@/lib/avatarColor";
import "../../styles/appointments.css";

type Status = "confirmed" | "waiting" | "completed" | "cancelled" | "no-show";

interface Appt {
  id: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  customerType: "women" | "men" | "child";
  status: Status;
  totalPrice: number;
  notes: string | null;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  staffId: string | null;
  staffName: string | null;
  resourceId: string | null;
  resourceName: string | null;
  services: Array<{ serviceId: string | null; name: string; price: number; quantity: number }>;
}

// Grid: 19 half-hour rows from 10:00 AM (600) to 7:30 PM (1170).
const GRID_START = 600;
const GRID_ROWS = 19;
const GRID_SPAN = GRID_ROWS * 30;

const STATUS_LABELS: Record<Status, string> = {
  confirmed: "Confirmed",
  waiting: "Waiting",
  completed: "Completed",
  cancelled: "Cancelled",
  "no-show": "No-show",
};

const STATUS_COLOR: Record<Status, string> = {
  confirmed: "violet",
  waiting: "lightgreen",
  completed: "mint",
  cancelled: "violet",
  "no-show": "violet",
};

function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function formatTime(totalMinutes: number, ampm = true): string {
  const h = Math.floor(totalMinutes / 60) % 24;
  const base = String(h % 12 || 12).padStart(2, "0") + ":" + String(totalMinutes % 60).padStart(2, "0");
  return ampm ? `${base} ${h >= 12 ? "PM" : "AM"}` : base;
}

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function dateLabel(date: string): string {
  return new Date(`${date}T12:00:00`)
    .toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    .replace(/^(\w+)( )/, "$1, ");
}

function shiftDate(date: string, days: number): string {
  const t = new Date(`${date}T12:00:00`);
  t.setDate(t.getDate() + days);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

function nowMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

interface PositionedAppointment {
  appointment: Appt;
  column: number;
  columns: number;
}

/** Lay out overlapping appointments side by side within a single time lane. */
function layoutOverlaps(items: Appt[]): PositionedAppointment[] {
  const result: PositionedAppointment[] = [];
  let cluster: Appt[] = [];
  let clusterEnd = -1;

  function flush() {
    if (cluster.length === 0) return;
    const columnEnds: number[] = [];
    const columns = cluster.map((a) => {
      const start = minutesOf(a.startTime);
      const end = start + a.durationMinutes;
      let column = columnEnds.findIndex((e) => e <= start);
      if (column === -1) {
        column = columnEnds.length;
        columnEnds.push(end);
      } else {
        columnEnds[column] = end;
      }
      return column;
    });
    cluster.forEach((a, index) =>
      result.push({ appointment: a, column: columns[index], columns: columnEnds.length }),
    );
    cluster = [];
    clusterEnd = -1;
  }

  for (const a of items) {
    const start = minutesOf(a.startTime);
    const end = start + a.durationMinutes;
    if (cluster.length > 0 && start >= clusterEnd) flush();
    cluster.push(a);
    clusterEnd = Math.max(clusterEnd, end);
  }
  flush();
  return result;
}

function AppointmentsPage() {
  const [appointments, setAppointments] = useState<Appt[]>([]);
  const [day, setDay] = useState(todayIso);
  const [loading, setLoading] = useState(true);
  const [staff, setStaff] = useState<ApiStaff[]>([]);
  const [resources, setResources] = useState<ResourceOption[]>([]);
  const services = useServicesStore((store) => store.services);
  const fetchServices = useServicesStore((store) => store.fetchServices);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [staffFilter, setStaffFilter] = useState("All Staff");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Appt | null>(null);
  const [prefill, setPrefill] = useState<{ staffId?: string; startTime?: string }>({});
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const datePickerRef = useRef<HTMLInputElement>(null);
  const confirmDialog = useConfirmStore((store) => store.confirm);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 920);
  const [showDetailModal, setShowDetailModal] = useState(false);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  // Staff, services and resources load once (named function + direct call —
  // inline `void (async …)()` effects are dropped from client bundles).
  useEffect(() => {
    let active = true;
    async function loadMeta() {
      try {
        const [staffRes, resourceRes] = await Promise.all([
          apiFetch<{ staff: ApiStaff[] }>("/api/v1/staff"),
          apiFetch<{ resources: ResourceOption[] }>("/api/v1/appointments/resources"),
        ]);
        if (active) {
          setStaff(staffRes.staff);
          setResources(resourceRes.resources);
        }
        void fetchServices();
      } catch {
        if (active) showToast("Could not load staff and services.");
      }
    }
    loadMeta();
    return () => { active = false; };
  }, [fetchServices]);

  // Appointments for the selected day.
  useEffect(() => {
    let active = true;
    async function loadAppointments() {
      setLoading(true);
      try {
        const res = await apiFetch<{ appointments: Appt[] }>(`/api/v1/appointments?date=${day}`);
        if (active) setAppointments(res.appointments);
      } catch {
        if (active) showToast("Could not load appointments.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadAppointments();
    return () => { active = false; };
  }, [day]);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  // Track the mobile breakpoint so we can switch to a modal preview.
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 920);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Body scroll lock + Escape close for the mobile detail modal.
  useEffect(() => {
    if (!showDetailModal) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); setShowDetailModal(false); return; }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [showDetailModal]);

  const matches = useMemo(() => {
    const q = query.toLowerCase().trim();
    return (a: Appt) =>
      (staffFilter === "All Staff" || a.staffId === staff.find((m) => m.name === staffFilter)?.id) &&
      (statusFilter === "All Status" || a.status === statusFilter) &&
      (!q || [a.customerName ?? "", a.services.map((s) => s.name).join(" "), a.staffName ?? "", a.status].join(" ").toLowerCase().includes(q));
  }, [query, staffFilter, statusFilter, staff]);

  const dayAppointments = useMemo(
    () => appointments.filter((a) => a.date === day && matches(a)).sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [appointments, day, matches],
  );

  const selectedAppointment = useMemo(
    () => appointments.find((a) => a.id === selected) ?? null,
    [appointments, selected],
  );

  async function reloadDay() {
    try {
      const res = await apiFetch<{ appointments: Appt[] }>(`/api/v1/appointments?date=${day}`);
      setAppointments(res.appointments);
    } catch {
      // keep the current list if the refresh fails
    }
  }

  function openNew(prefillValues: { staffId?: string; startTime?: string } = {}) {
    setEditing(null);
    setPrefill(prefillValues);
    setFormOpen(true);
  }

  function openEdit(appt: Appt) {
    setEditing(appt);
    setPrefill({});
    setFormOpen(true);
  }

  async function updateStatus(appt: Appt, status: Status, message: string) {
    try {
      const res = await apiFetch<{ appointment: Appt }>(`/api/v1/appointments/${appt.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setAppointments((prev) => prev.map((item) => (item.id === appt.id ? res.appointment : item)));
      showToast(message);
    } catch {
      showToast("Could not update the appointment.");
    }
  }

  async function handleDetailAction(action: string) {
    if (!selectedAppointment) return;
    if (action === "edit") { openEdit(selectedAppointment); return; }
    if (action === "cancel") {
      const confirmed = await confirmDialog({
        title: "Cancel appointment?",
        message: `${selectedAppointment.customerName ?? "This appointment"} will be marked as cancelled.`,
        confirmLabel: "Cancel appointment",
        tone: "danger",
      });
      if (confirmed) updateStatus(selectedAppointment, "cancelled", "Appointment cancelled.");
      return;
    }
    if (action === "complete") updateStatus(selectedAppointment, "completed", "Marked as completed.");
    if (action === "delete") {
      const confirmed = await confirmDialog({
        title: "Delete appointment?",
        message: `${selectedAppointment.customerName ?? "This appointment"} will be permanently removed.`,
        confirmLabel: "Delete",
        tone: "danger",
      });
      if (!confirmed) return;
      try {
        await apiFetch(`/api/v1/appointments/${selectedAppointment.id}`, { method: "DELETE" });
        setAppointments((prev) => prev.filter((item) => item.id !== selectedAppointment.id));
        setSelected(null);
        showToast("Appointment deleted.");
      } catch {
        showToast("Could not delete the appointment.");
      }
    }
  }

  function exportCsv() {
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [
      ["Date", "Start", "Customer", "Services", "Staff", "Resource", "Duration", "Status", "Total"],
      ...dayAppointments.map((a) => [
        a.date, a.startTime, a.customerName ?? "", a.services.map((s) => s.name).join(" + "),
        a.staffName ?? "", a.resourceName ?? "", `${a.durationMinutes}m`, STATUS_LABELS[a.status], a.totalPrice,
      ]),
    ].map((row) => row.map(quote).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `salondesk-appointments-${day}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Appointments exported.");
  }

  function eventStyle(a: Appt): React.CSSProperties {
    const top = ((minutesOf(a.startTime) - GRID_START) / GRID_SPAN) * 100;
    const height = Math.max((a.durationMinutes / GRID_SPAN) * 100, 10.3);
    return { top: `${top}%`, height: `${height}%` };
  }

  function renderEvent({ appointment: a, column, columns }: PositionedAppointment) {
    const isCancelled = a.status === "cancelled" || a.status === "no-show";
    return (
      <button
        key={a.id}
        type="button"
        aria-label={`${a.customerName ?? "Appointment"} ${formatTime(minutesOf(a.startTime))}`}
        className={`appointments-event ${STATUS_COLOR[a.status]} ${selected === a.id ? "selected" : ""} ${isCancelled ? "cancelled" : ""}`}
        style={{
          ...eventStyle(a),
          left: `calc(${(column * 100) / columns}% + 0.4375em)`,
          width: `calc(${100 / columns}% - 0.625em)`,
        }}
        onClick={(event) => { event.stopPropagation(); setSelected(a.id); if (isMobile) setShowDetailModal(true); }}
      >
        <strong>{a.customerName ?? "Appointment"}</strong>
        <span>{a.services.map((s) => s.name).join(" + ")}</span>
        <div>{formatTime(minutesOf(a.startTime), false)} – {formatTime(minutesOf(a.startTime) + a.durationMinutes, false)} ({a.durationMinutes}m)</div>
        {a.status === "completed" && <span className="appointments-done"><Check aria-hidden="true" /></span>}
      </button>
    );
  }

  function renderDayGrid() {
    const today = day === todayIso();
    const now = nowMinutes();
    const showNow = today && now >= GRID_START && now <= GRID_START + GRID_SPAN;
    const nowTop = 3 + ((now - GRID_START) / GRID_SPAN) * 36.125;
    const positioned = layoutOverlaps(dayAppointments);
    return (
      <div className="appointments-calendar">
        <div className="appointments-col-head">Time</div>
        <div className="appointments-col-head">Appointments</div>

        <div className="appointments-time-col">
          {Array.from({ length: GRID_ROWS }, (_, i) => (
            <div key={i}>{formatTime(GRID_START + i * 30)}</div>
          ))}
        </div>

        <div
          className="appointments-lane"
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const row = Math.floor(((event.clientY - rect.top) / rect.height) * GRID_ROWS);
            const minutes = GRID_START + Math.max(0, Math.min(GRID_ROWS * 30 - 30, row * 30));
            const h = Math.floor(minutes / 60);
            const m = minutes % 60;
            openNew({ startTime: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}` });
          }}
        >
          {positioned.map(renderEvent)}
        </div>

        {showNow && (
          <div className="appointments-now-line" style={{ top: `${nowTop}em` }} aria-hidden="true">
            <span>{formatTime(now)}</span>
          </div>
        )}
      </div>
    );
  }

  function renderDetail() {
    const a = selectedAppointment;
    if (!a) {
      return <div className="appointments-empty">Select an appointment to view its details.</div>;
    }
    const detailItems: Array<{ icon: React.ReactNode; text: string }> = [
      { icon: <CalendarDays aria-hidden="true" />, text: dateLabel(a.date) },
      { icon: <Clock aria-hidden="true" />, text: `${formatTime(minutesOf(a.startTime))} – ${formatTime(minutesOf(a.startTime) + a.durationMinutes)} (${a.durationMinutes} minutes)` },
      { icon: <Scissors aria-hidden="true" />, text: a.services.map((s) => `${s.name}${s.quantity > 1 ? ` × ${s.quantity}` : ""}`).join(", ") },
      { icon: <Users aria-hidden="true" />, text: `Assigned to: ${a.staffName ?? "Any staff"}` },
      { icon: <DoorOpen aria-hidden="true" />, text: `Resource: ${a.resourceName ?? "None"}` },
      { icon: <IndianRupee aria-hidden="true" />, text: `Total: ₹${a.totalPrice.toLocaleString("en-IN")} (${a.customerType})` },
    ];
    return (
      <>
        <div className="appointments-customer">
          <span className="appointments-initials" style={{ background: avatarColor(a.customerPhone ?? a.id), color: "#fff" }}>
            {(a.customerName ?? "?").split(" ").map((part) => part[0]).slice(0, 2).join("")}
          </span>
          <div>
            <h3>{a.customerName ?? "Appointment"}</h3>
            <p><Phone aria-hidden="true" /> {a.customerPhone ?? "No phone"}</p>
          </div>
        </div>

        <div className="appointments-details-list">
          {detailItems.map((item, index) => (
            <div key={index}>{item.icon}<span>{item.text}</span></div>
          ))}
          <div className="appointments-status-ok">
            <Check aria-hidden="true" />
            <span>Status:&nbsp;<b className={`appointments-status ${a.status.toLowerCase()}`}>{STATUS_LABELS[a.status]}</b></span>
          </div>
          {a.notes && <div className="appointments-detail-notes"><span>Notes</span><p>{a.notes}</p></div>}
        </div>

        <div className="appointments-detail-actions">
          <button type="button" className="appointments-primary" onClick={() => handleDetailAction("edit")}>
            <Pencil aria-hidden="true" /> Edit Appointment
          </button>
          <button type="button" disabled={a.status === "completed"} onClick={() => handleDetailAction("complete")}>
            <Check aria-hidden="true" /> Mark as Completed
          </button>
          <button type="button" disabled={a.status === "cancelled"} onClick={() => handleDetailAction("cancel")}>
            <X aria-hidden="true" /> Cancel
          </button>
          <button type="button" onClick={() => handleDetailAction("delete")}>
            <Trash2 aria-hidden="true" /> Delete
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="appointments-page">
      <input
        ref={datePickerRef}
        type="date"
        value={day}
        onChange={(event) => event.target.value && setDay(event.target.value)}
        style={{ position: "absolute", width: 1, opacity: 0, pointerEvents: "none" }}
        tabIndex={-1}
        aria-hidden="true"
      />

      <div className="appointments-content">
        <AppointmentsPageHeader
          onNewAppointment={() => openNew()}
          onExport={exportCsv}
        />

        <div className="appointments-workspace">
          <section className="appointments-panel appointments-calendar-panel">
            <div className="appointments-toolbar">
              <div className="appointments-date-controls">
                <button type="button" aria-label="Previous day" onClick={() => setDay(shiftDate(day, -1))}>
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <button type="button" className="appointments-date-label" onClick={() => datePickerRef.current?.showPicker()}>
                  <CalendarDays className="size-4" aria-hidden="true" />
                  <span>{dateLabel(day)}</span>
                </button>
                <button type="button" aria-label="Next day" onClick={() => setDay(shiftDate(day, 1))}>
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </div>

              <div className="appointments-filters">
                <label className="appointments-inline-search">
                  <Search aria-hidden="true" />
                  <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search appointments..." aria-label="Search appointments" />
                </label>
                <label className="appointments-filter">
                  <Users aria-hidden="true" />
                  <select aria-label="Filter staff" value={staffFilter} onChange={(event) => setStaffFilter(event.target.value)}>
                    <option>All Staff</option>
                    {staff.map((member) => <option key={member.id}>{member.name}</option>)}
                  </select>
                </label>
                <label className="appointments-filter">
                  <SlidersHorizontal aria-hidden="true" />
                  <select aria-label="Filter status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                    <option>All Status</option>
                    {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value}>{label}</option>)}
                  </select>
                </label>
              </div>
            </div>

            <div className="appointments-schedule-scroll">
              {loading ? <SkeletonLoader variant="table" label="Loading appointments" rows={5} /> : renderDayGrid()}
            </div>
          </section>

          {!isMobile && (
            <aside className="appointments-panel appointments-detail">
              <div className="appointments-detail-header">
                <h2>Appointment Details</h2>
                <button type="button" className="appointments-icon-button" aria-label="Close details" onClick={() => setSelected(null)}>
                  <X className="size-5" aria-hidden="true" />
                </button>
              </div>
              <div className="appointments-detail-body">{renderDetail()}</div>
            </aside>
          )}
        </div>
      </div>

      {isMobile && selected && showDetailModal && (
        <div
          className="appointments-modal-backdrop"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setShowDetailModal(false); }}
        >
          <div className="appointments-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="appointments-modal-title">
            <div className="appointments-modal-header">
              <h2 id="appointments-modal-title">Appointment Details</h2>
              <button type="button" className="appointments-modal-close" aria-label="Close preview" onClick={() => setShowDetailModal(false)}>
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <div className="appointments-modal-body">{renderDetail()}</div>
            <div className="appointments-modal-foot">
              <button type="button" onClick={() => setShowDetailModal(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {formOpen && (
        <AppointmentForm
          staff={staff}
          services={services}
          resources={resources}
          initial={editing}
          defaultDate={day}
          prefill={prefill}
          onClose={() => { setFormOpen(false); setEditing(null); setPrefill({}); }}
          onSaved={async () => {
            setFormOpen(false);
            setEditing(null);
            setPrefill({});
            showToast(editing ? "Appointment updated." : "Appointment booked.");
            await reloadDay();
          }}
        />
      )}

      {toast && <div className="appointments-toast" role="status">{toast}</div>}
    </div>
  );
}

export default AppointmentsPage;