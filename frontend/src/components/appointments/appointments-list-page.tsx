"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";

/* eslint-disable @next/next/no-img-element -- staff avatars come from R2 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  Calendar,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
  DoorOpen,
  Eye,
  IndianRupee,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Phone,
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
import "../../styles/appointments-list.css";

type Status = "confirmed" | "waiting" | "completed" | "cancelled" | "no-show";

interface ListAppt {
  id: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  customerType: "women" | "men" | "child";
  status: Status;
  totalPrice: number;
  notes: string | null;
  customerId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  staffId: string | null;
  staffName: string | null;
  resourceId: string | null;
  resourceName: string | null;
  services: Array<{ serviceId: string | null; name: string; price: number; quantity: number }>;
}

const STATUS_LABELS: Record<Status, string> = {
  confirmed: "Confirmed",
  waiting: "Waiting",
  completed: "Completed",
  cancelled: "Cancelled",
  "no-show": "No-Show",
};
const STATUS_ORDER: Status[] = ["confirmed", "waiting", "completed", "cancelled", "no-show"];
const ROWS_OPTIONS = [10, 25, 50];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function formatTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60) % 24;
  return (
    String(h % 12 || 12).padStart(2, "0") +
    ":" +
    String(totalMinutes % 60).padStart(2, "0") +
    " " +
    (h >= 12 ? "PM" : "AM")
  );
}

function dateLabel(date: string): string {
  return new Date(`${date}T12:00:00`)
    .toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    })
    .replace(/^(\w+)( )/, "$1, ");
}

function shiftDate(date: string, days: number): string {
  const t = new Date(`${date}T12:00:00`);
  t.setDate(t.getDate() + days);
  return (
    t.getFullYear() +
    "-" +
    String(t.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(t.getDate()).padStart(2, "0")
  );
}

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function initials(name: string): string {
  // Single initial: the first letter of the name only.
  return (name.trim()[0] ?? "?").toUpperCase();
}

function serviceNames(a: ListAppt): string {
  return a.services.map((s) => `${s.name}${s.quantity > 1 ? ` × ${s.quantity}` : ""}`).join(" + ");
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function AppointmentsListPage() {
  const [appointments, setAppointments] = useState<ListAppt[]>([]);
  const [day, setDay] = useState(todayIso);
  const [loading, setLoading] = useState(true);
  const [staff, setStaff] = useState<ApiStaff[]>([]);
  const [resources, setResources] = useState<ResourceOption[]>([]);
  const services = useServicesStore((store) => store.services);
  const fetchServices = useServicesStore((store) => store.fetchServices);

  const [statusFilter, setStatusFilter] = useState<"All Appointments" | Status>("All Appointments");
  const [staffFilter, setStaffFilter] = useState("All Staff");
  const [serviceFilter, setServiceFilter] = useState("All Services");
  const [resourceFilter, setResourceFilter] = useState("All Resources");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ListAppt | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const datePickerRef = useRef<HTMLInputElement>(null);
  const detailRef = useRef<HTMLElement>(null);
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

  // All appointments (the table still shows only the selected day; the full
  // list powers the customer summary in the details panel).
  useEffect(() => {
    let active = true;
    async function loadAppointments() {
      setLoading(true);
      try {
        const res = await apiFetch<{ appointments: ListAppt[] }>("/api/v1/appointments");
        if (active) setAppointments(res.appointments);
      } catch {
        if (active) showToast("Could not load appointments.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadAppointments();
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  // Close the row menu on Escape.
  useEffect(() => {
    if (menuFor === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuFor(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuFor]);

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

  const dayRows = useMemo(
    () => appointments.filter((a) => a.date === day),
    [appointments, day],
  );

  const serviceOptions = useMemo(
    () => [...new Set(appointments.flatMap((a) => a.services.map((s) => s.name)))].sort(),
    [appointments],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { "All Appointments": dayRows.length };
    STATUS_ORDER.forEach((status) => { counts[status] = 0; });
    dayRows.forEach((a) => { counts[a.status] = (counts[a.status] ?? 0) + 1; });
    return counts;
  }, [dayRows]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const list = dayRows.filter(
      (a) =>
        (statusFilter === "All Appointments" || a.status === statusFilter) &&
        (staffFilter === "All Staff" || a.staffName === staffFilter) &&
        (serviceFilter === "All Services" || a.services.some((s) => s.name === serviceFilter)) &&
        (resourceFilter === "All Resources" || a.resourceName === resourceFilter) &&
        (!q ||
          [a.customerName ?? "", serviceNames(a), a.staffName ?? "", a.customerPhone ?? "", a.resourceName ?? ""]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    );
    return [...list].sort((a, b) =>
      sortAsc
        ? minutesOf(a.startTime) - minutesOf(b.startTime)
        : minutesOf(b.startTime) - minutesOf(a.startTime),
    );
  }, [dayRows, statusFilter, staffFilter, serviceFilter, resourceFilter, query, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = filtered.slice(
    (currentPage - 1) * rowsPerPage,
    currentPage * rowsPerPage,
  );
  const selectedRow = useMemo(
    () => appointments.find((a) => a.id === selected) ?? null,
    [appointments, selected],
  );

  // Customer summary from every appointment we know about.
  const customerSummary = useMemo(() => {
    const a = selectedRow;
    if (!a?.customerId) return null;
    const mine = appointments.filter((item) => item.customerId === a.customerId);
    const visits = mine.length;
    const spend = mine
      .filter((item) => item.status !== "cancelled" && item.status !== "no-show")
      .reduce((sum, item) => sum + item.totalPrice, 0);
    const lastVisit = mine
      .filter((item) => item.status !== "cancelled" && item.date <= todayIso())
      .sort((x, y) => y.date.localeCompare(x.date))[0]?.date ?? null;
    return {
      visits: String(visits),
      spend: `₹${spend.toLocaleString("en-IN")}`,
      lastVisit: lastVisit ? dateLabel(lastVisit).replace(/,\s\d{4}$/, "") : "—",
    };
  }, [selectedRow, appointments]);

  function selectRow(id: string) {
    setSelected(id);
    setMenuFor(null);
    if (isMobile) {
      setShowDetailModal(true);
    } else {
      detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function setDayAndReset(next: string) {
    setDay(next);
    setSelected(null);
    setPage(1);
  }

  function openNew() {
    setEditing(null);
    setFormOpen(true);
    setMenuFor(null);
  }

  function openEdit(row: ListAppt) {
    setEditing(row);
    setFormOpen(true);
    setMenuFor(null);
  }

  async function reload() {
    try {
      const res = await apiFetch<{ appointments: ListAppt[] }>("/api/v1/appointments");
      setAppointments(res.appointments);
    } catch {
      // keep the current list if the refresh fails
    }
  }

  async function updateStatus(row: ListAppt, status: Status, message: string) {
    setMenuFor(null);
    try {
      await apiFetch(`/api/v1/appointments/${row.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await reload();
      showToast(message);
    } catch {
      showToast("Could not update the appointment.");
    }
  }

  async function handleDelete(row: ListAppt) {
    setMenuFor(null);
    const confirmed = await confirmDialog({
      title: "Delete appointment?",
      message: `${row.customerName ?? "This appointment"} will be permanently removed.`,
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/v1/appointments/${row.id}`, { method: "DELETE" });
      if (selected === row.id) setSelected(null);
      await reload();
      showToast("Appointment deleted.");
    } catch {
      showToast("Could not delete the appointment.");
    }
  }

  function exportCsv() {
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [
      ["Date", "Time", "Customer", "Phone", "Service(s)", "Staff", "Resource", "Duration", "Amount", "Status"],
      ...filtered.map((a) => [
        a.date, a.startTime, a.customerName ?? "", a.customerPhone ?? "", serviceNames(a),
        a.staffName ?? "", a.resourceName ?? "", `${a.durationMinutes} min`, a.totalPrice, STATUS_LABELS[a.status],
      ]),
    ]
      .map((row) => row.map(quote).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `salondesk-appointments-list-${day}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Appointment list exported.");
  }

  function openDatePicker() {
    try {
      datePickerRef.current?.showPicker();
    } catch {
      showToast("Use the previous and next day buttons to navigate.");
    }
  }

  const dateText = dateLabel(day);

  // -------------------------------------------------------------------------
  // Details panel
  // -------------------------------------------------------------------------

  function renderDetail() {
    const a = selectedRow;
    if (!a) {
      return <div className="list-empty">Select an appointment to view its details.</div>;
    }
    const facts = [
      { icon: <Calendar aria-hidden="true" />, text: dateLabel(a.date) },
      {
        icon: <Clock aria-hidden="true" />,
        text: `${formatTime(minutesOf(a.startTime))} – ${formatTime(minutesOf(a.startTime) + a.durationMinutes)} (${a.durationMinutes} minutes)`,
      },
      { icon: <Scissors aria-hidden="true" />, text: serviceNames(a) },
      { icon: <Users aria-hidden="true" />, text: `Assigned to: ${a.staffName ?? "Any staff"}` },
      { icon: <DoorOpen aria-hidden="true" />, text: `Resource: ${a.resourceName ?? "None"}` },
      { icon: <IndianRupee aria-hidden="true" />, text: `Total: ₹${a.totalPrice.toLocaleString("en-IN")} (${a.customerType})` },
    ];
    return (
      <>
        <div className="list-customer">
          <span className="list-initials" style={{ background: avatarColor(a.customerPhone ?? a.id), color: "#fff" }}>
            {initials(a.customerName ?? "?")}
          </span>
          <div className="list-customer-info">
            <h3>{a.customerName ?? "Appointment"}</h3>
            <p><Phone aria-hidden="true" /> {a.customerPhone ?? "No phone"}</p>
          </div>
          <div className="list-contact-actions">
            <button
              type="button"
              aria-label="Call"
              disabled={!a.customerPhone}
              onClick={() => { if (a.customerPhone) window.location.href = `tel:${a.customerPhone}`; }}
            >
              <Phone aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="WhatsApp"
              className="whatsapp"
              disabled={!a.customerPhone}
              onClick={() => {
                if (!a.customerPhone) return;
                window.open(`https://wa.me/${a.customerPhone.replace(/\D/g, "")}`, "_blank", "noopener");
              }}
            >
              <MessageSquare aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="list-facts">
          {facts.map((fact, i) => <div key={i}>{fact.icon}<span>{fact.text}</span></div>)}
          <div className="ok">
            <CircleCheck aria-hidden="true" />
            <span>Status:&nbsp;<b className={`list-status ${a.status}`}>{STATUS_LABELS[a.status]}</b></span>
          </div>
          {a.notes && (
            <div className="list-notes-block">
              <span>Notes</span>
              <p>{a.notes}</p>
            </div>
          )}
        </div>

        <div className="list-detail-actions">
          <button type="button" className="primary" onClick={() => openEdit(a)}><Pencil aria-hidden="true" /> Edit Appointment</button>
          <button type="button" onClick={() => openEdit(a)}><CalendarDays aria-hidden="true" /> Reschedule</button>
          <button type="button" disabled={a.status === "cancelled"} onClick={() => updateStatus(a, "cancelled", "Appointment cancelled.")}><X aria-hidden="true" /> Cancel</button>
          <button type="button" disabled={a.status === "completed" || a.status === "cancelled"} onClick={() => updateStatus(a, "completed", "Marked as completed.")}><Check aria-hidden="true" /> Mark as Completed</button>
          <button type="button" onClick={() => handleDelete(a)}><Trash2 aria-hidden="true" /> Delete</button>
        </div>

        {customerSummary && (
          <>
            <div className="list-divider" />
            <h3 className="list-summary-title">Customer Summary</h3>
            <div className="list-summary-grid">
              <div className="list-summary-box">
                <div className="symbol"><CalendarDays aria-hidden="true" /></div>
                <div><span>Total Visits</span><strong>{customerSummary.visits}</strong></div>
              </div>
              <div className="list-summary-box">
                <div className="symbol"><IndianRupee aria-hidden="true" /></div>
                <div><span>Total Spend</span><strong>{customerSummary.spend}</strong></div>
              </div>
              <div className="list-summary-box">
                <div className="symbol"><Clock aria-hidden="true" /></div>
                <div><span>Last Visit</span><strong>{customerSummary.lastVisit}</strong></div>
              </div>
            </div>
          </>
        )}
      </>
    );
  }

  // -------------------------------------------------------------------------
  // Page
  // -------------------------------------------------------------------------

  return (
    <div className="appointments-list-page">
      <input
        ref={datePickerRef}
        type="date"
        value={day}
        onChange={(event) => event.target.value && setDayAndReset(event.target.value)}
        style={{ position: "absolute", width: 1, opacity: 0, pointerEvents: "none" }}
        tabIndex={-1}
        aria-hidden="true"
      />

      <AppointmentsPageHeader
        onNewAppointment={openNew}
        onExport={exportCsv}
      />

      <div className="list-workspace">
        <section className="list-panel">
          <div className="list-toolbar-top">
            <div className="list-date-controls">
              <button type="button" aria-label="Previous day" onClick={() => setDayAndReset(shiftDate(day, -1))}><ChevronLeft className="size-4" aria-hidden="true" /></button>
              <button type="button" className="date-label" onClick={openDatePicker}><CalendarDays className="size-4" aria-hidden="true" /> {dateText}</button>
              <button type="button" aria-label="Next day" onClick={() => setDayAndReset(shiftDate(day, 1))}><ChevronRight className="size-4" aria-hidden="true" /></button>
            </div>
            <div className="list-status-chips">
              {(["All Appointments", ...STATUS_ORDER] as Array<"All Appointments" | Status>).map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className={`status-chip ${chip === "All Appointments" ? "all" : chip} ${statusFilter === chip ? "active" : ""}`}
                  onClick={() => { setStatusFilter(chip); setPage(1); }}
                >
                  {chip === "All Appointments" ? chip : STATUS_LABELS[chip]} <span>{statusCounts[chip] ?? 0}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="list-toolbar-filters">
            <label className="list-filter"><Users aria-hidden="true" /><select aria-label="Filter staff" value={staffFilter} onChange={(e) => { setStaffFilter(e.target.value); setPage(1); }}><option>All Staff</option>{staff.map((s) => <option key={s.id}>{s.name}</option>)}</select></label>
            <label className="list-filter"><SlidersHorizontal aria-hidden="true" /><select aria-label="Filter service" value={serviceFilter} onChange={(e) => { setServiceFilter(e.target.value); setPage(1); }}><option>All Services</option>{serviceOptions.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label className="list-filter"><CircleCheck aria-hidden="true" /><select aria-label="Filter status" value={statusFilter === "All Appointments" ? "All Status" : STATUS_LABELS[statusFilter]} onChange={(e) => { setStatusFilter(e.target.value === "All Status" ? "All Appointments" : (STATUS_ORDER.find((s) => STATUS_LABELS[s] === e.target.value) ?? "All Appointments")); setPage(1); }}><option>All Status</option>{STATUS_ORDER.map((s) => <option key={s}>{STATUS_LABELS[s]}</option>)}</select></label>
            <label className="list-filter"><DoorOpen aria-hidden="true" /><select aria-label="Filter resource" value={resourceFilter} onChange={(e) => { setResourceFilter(e.target.value); setPage(1); }}><option>All Resources</option>{resources.map((r) => <option key={r.id}>{r.name}</option>)}</select></label>
            <label className="list-search"><Search aria-hidden="true" /><input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder="Search by customer name, mobile, or service..." aria-label="Search appointments" /></label>
          </div>

          <div className="list-table-wrap">
            <table className="list-table">
              <thead>
                <tr>
                  <th><button type="button" className="sort-button" onClick={() => setSortAsc((v) => !v)}>Time <ArrowUpDown aria-hidden="true" /></button></th>
                  <th>Customer</th>
                  <th>Service(s)</th>
                  <th>Staff</th>
                  <th>Resource</th>
                  <th>Duration</th>
                  <th>Amount (₹)</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((a) => {
                  const member = staff.find((m) => m.id === a.staffId);
                  return (
                    <tr key={a.id} className={selected === a.id ? "selected" : ""} onClick={() => selectRow(a.id)}>
                      <td className="time-cell">{formatTime(minutesOf(a.startTime))}</td>
                      <td>
                        <div className="person-cell">
                          <span className="avatar-fallback" style={{ background: avatarColor(a.customerPhone ?? a.id), color: "#fff" }}>
                            {initials(a.customerName ?? "?")}
                          </span>
                          <span><b>{a.customerName ?? "—"}</b><small>{a.customerPhone ?? ""}</small></span>
                        </div>
                      </td>
                      <td>{serviceNames(a)}</td>
                      <td>
                        <div className="person-cell">
                          {member?.photoUrl
                            ? <img src={member.photoUrl} alt="" />
                            : <span className="avatar-fallback" style={{ background: avatarColor(a.staffId ?? a.staffName ?? "?"), color: "#fff" }}>
                                {initials(a.staffName ?? "?")}
                              </span>}
                          <span><b>{a.staffName ?? "Any"}</b><small>{member?.staffType ?? ""}</small></span>
                        </div>
                      </td>
                      <td>{a.resourceName ?? "—"}</td>
                      <td>{a.durationMinutes} min</td>
                      <td className="amount-cell">₹{a.totalPrice.toLocaleString("en-IN")}</td>
                      <td><span className={`list-status ${a.status}`}>{STATUS_LABELS[a.status]}</span></td>
                      <td className="actions-cell" onClick={(e) => e.stopPropagation()}>
                        <button type="button" aria-label={`Edit ${a.customerName ?? "appointment"}`} onClick={() => openEdit(a)}><Pencil aria-hidden="true" /></button>
                        <button type="button" aria-label={`View ${a.customerName ?? "appointment"}`} onClick={() => selectRow(a.id)}><Eye aria-hidden="true" /></button>
                        <div className="row-menu-wrap">
                          <button type="button" aria-label="More actions" aria-expanded={menuFor === a.id} onClick={() => setMenuFor(menuFor === a.id ? null : a.id)}><MoreHorizontal aria-hidden="true" /></button>
                          {menuFor === a.id && (
                            <div className="row-menu" role="menu">
                              <button type="button" role="menuitem" onClick={() => selectRow(a.id)}><Eye aria-hidden="true" /> View details</button>
                              <button type="button" role="menuitem" onClick={() => openEdit(a)}><Pencil aria-hidden="true" /> Edit appointment</button>
                              <button type="button" role="menuitem" disabled={a.status === "completed" || a.status === "cancelled"} onClick={() => updateStatus(a, "completed", "Marked as completed.")}><Check aria-hidden="true" /> Mark as completed</button>
                              <button type="button" role="menuitem" disabled={a.status === "cancelled"} onClick={() => updateStatus(a, "cancelled", "Appointment cancelled.")}><X aria-hidden="true" /> Cancel appointment</button>
                              <button type="button" role="menuitem" className="danger" onClick={() => handleDelete(a)}><Trash2 aria-hidden="true" /> Delete</button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {loading && <SkeletonLoader variant="table" label="Loading appointments" rows={5} />}
            {!loading && pagedRows.length === 0 && <div className="list-empty">No matching appointments.</div>}
          </div>

          <div className="list-pagination">
            <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} appointments</span>
            <div className="page-buttons">
              <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="size-4" aria-hidden="true" /></button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button key={p} type="button" className={p === currentPage ? "active" : ""} onClick={() => setPage(p)}>{p}</button>
              ))}
              <button type="button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight className="size-4" aria-hidden="true" /></button>
            </div>
            <label className="rows-select">Rows per page: <select aria-label="Rows per page" value={rowsPerPage} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }}>{ROWS_OPTIONS.map((n) => <option key={n}>{n}</option>)}</select></label>
          </div>
        </section>

        {!isMobile && (
          <aside className="list-detail-panel" ref={detailRef}>
            <div className="list-detail-header"><h2>Appointment Details</h2><button type="button" aria-label="Close details" onClick={() => setSelected(null)}><X className="size-5" aria-hidden="true" /></button></div>
            <div className="list-detail-body">{renderDetail()}</div>
          </aside>
        )}
      </div>

      {isMobile && selected && showDetailModal && selectedRow && (
        <div
          className="list-modal-backdrop"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setShowDetailModal(false); }}
        >
          <div className="list-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="list-modal-title">
            <div className="list-modal-header">
              <h2 id="list-modal-title">Appointment Details</h2>
              <button type="button" className="list-modal-close" aria-label="Close preview" onClick={() => setShowDetailModal(false)}>
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <div className="list-modal-body">{renderDetail()}</div>
            <div className="list-modal-foot">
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
          onClose={() => { setFormOpen(false); setEditing(null); }}
          onSaved={async () => {
            setFormOpen(false);
            setEditing(null);
            showToast(editing ? "Appointment updated." : "Appointment booked.");
            await reload();
          }}
        />
      )}

      {toast && <div className="list-toast" role="status">{toast}</div>}
    </div>
  );
}

export default AppointmentsListPage;