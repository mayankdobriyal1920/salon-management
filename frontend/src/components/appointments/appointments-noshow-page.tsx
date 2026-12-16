"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  Ban,
  Calendar,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
  DoorOpen,
  Download,
  Eye,
  Hourglass,
  IndianRupee,
  List,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  PersonWalking,
  Phone,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Users,
  X,
} from "lucide-react";
import { AppointmentsSubNav } from "./appointments-subnav";
import "../../styles/appointments-noshow.css";

// ---------------------------------------------------------------------------
// Types & sample data
// ---------------------------------------------------------------------------

type NoShowStatus = "No-Show" | "Cancelled" | "Completed" | "Confirmed";
type StatusFilter = "All" | "No-Show" | "Cancelled";

interface NoShowAppointment {
  id: number;
  time: string;
  customer: string;
  phone: string;
  avatar?: string;
  service: string;
  staff: string;
  role: string;
  resource: string;
  duration: number;
  amount: number;
  status: NoShowStatus;
  date: string;
  notes: string;
  reason?: string;
}

const BASE_DATE = "2026-12-15";
const STORAGE_KEY = "salondesk-appointments-noshow-v1";
const ROWS_OPTIONS = [10, 25, 50];

const STAFF_OPTIONS = ["Aman", "Neha", "Raj", "Pooja"];
const RESOURCE_OPTIONS = ["Chair C1", "Chair C2", "Chair C3", "Room 1", "Room 2"];
const STATUS_OPTIONS: NoShowStatus[] = ["No-Show", "Cancelled", "Completed", "Confirmed"];
const REASON_OPTIONS = [
  "Client cancelled",
  "Client no-show",
  "Staff unavailable",
  "Double booked",
  "Other",
];

const STAFF_AVATARS: Record<string, string> = {
  Aman: "/appointments/aman.png",
  Neha: "/appointments/neha.png",
  Raj: "/appointments/raj.png",
  Pooja: "/appointments/pooja.png",
};

const CUSTOMER_AVATARS: Record<string, string> = {
  "Rohit Verma": "/dashboard/dashboard-3.png",
  "Priya Sharma": "/dashboard/dashboard-4.png",
  "Vikas Jain": "/dashboard/dashboard-5.png",
  "Sneha Gupta": "/dashboard/dashboard-6.png",
  "Karan Mehta": "/dashboard/dashboard-7.png",
  "Megha Desai": "/appointments/megha-desai.png",
};

const KNOWN_CUSTOMER_ID = 7;
const KNOWN_CUSTOMER = {
  visits: "12",
  spend: "₹24,600",
  lastVisit: "10 Dec 2026",
  points: "1,250",
};

const INITIAL_ROWS_DATA: Array<[
  string, string, string, string, string, string, string, number, number, NoShowStatus, string
]> = [
  ["10:00", "Rohit Verma", "+91 98765 43210", "Haircut + Beard Trim", "Aman", "Stylist", "Chair C1", 45, 499, "Cancelled", "Client cancelled"],
  ["10:30", "Priya Sharma", "+91 91234 56780", "Hair Colour", "Neha", "Colourist", "Chair C2", 90, 2499, "No-Show", "Client no-show"],
  ["11:00", "Vikas Jain", "+91 99887 66554", "Haircut", "Raj", "Stylist", "Chair C1", 30, 299, "Completed", ""],
  ["11:30", "Sneha Gupta", "+91 98765 11223", "Facial", "Pooja", "Therapist", "Room 1", 60, 1899, "Cancelled", "Double booked"],
  ["12:00", "Karan Mehta", "+91 90123 44556", "Haircut", "Aman", "Stylist", "Chair C3", 30, 299, "No-Show", "Client no-show"],
  ["13:30", "Megha Desai", "+91 98765 43210", "Hair Colour + Treatment", "Neha", "Colourist", "Chair C2", 90, 2122, "Completed", ""],
  ["14:00", "Aditya Roy", "+91 99887 66543", "Beard Trim", "Raj", "Stylist", "Chair C1", 30, 199, "Cancelled", "Staff unavailable"],
  ["15:00", "Ritika Malhotra", "+91 91234 55667", "Facial + Cleanup", "Pooja", "Therapist", "Room 2", 60, 1899, "No-Show", "Client cancelled"],
  ["15:30", "Ankit Singh", "+91 99876 55432", "Body Massage", "Pooja", "Therapist", "Room 1", 60, 2499, "Cancelled", "Client cancelled"],
  ["16:00", "Simran Kaur", "+91 98765 33445", "Highlights", "Neha", "Colourist", "Room 2", 60, 1899, "No-Show", "Client no-show"],
];

const INITIAL_ROWS: NoShowAppointment[] = INITIAL_ROWS_DATA.map((row, index) => {
  const [time, customer, phone, service, staff, role, resource, duration, amount, status, reason] = row;
  return {
    id: index + 1,
    time,
    customer,
    phone,
    avatar: CUSTOMER_AVATARS[customer],
    service,
    staff,
    role,
    resource,
    duration,
    amount,
    status,
    date: BASE_DATE,
    notes: "",
    reason,
  };
});

interface EditorState {
  mode: "New Entry" | "Edit Entry";
  id: number | null;
  customer: string;
  service: string;
  staff: string;
  resource: string;
  date: string;
  start: string;
  duration: number;
  amount: number;
  status: NoShowStatus;
  reason: string;
  notes: string;
}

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

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("");
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function AppointmentsNoShowPage() {
  const [rows, setRows] = useState<NoShowAppointment[]>(INITIAL_ROWS);
  const [day, setDay] = useState(BASE_DATE);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [staffFilter, setStaffFilter] = useState("All Staff");
  const [serviceFilter, setServiceFilter] = useState("All Services");
  const [statusSelect, setStatusSelect] = useState("All Status");
  const [resourceFilter, setResourceFilter] = useState("All Resources");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [sortAsc, setSortAsc] = useState(true);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [info, setInfo] = useState<{ title: string; text: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<number | null>(null);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const datePickerRef = useRef<HTMLInputElement>(null);
  const detailRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored && active) setRows(JSON.parse(stored) as NoShowAppointment[]);
      } catch {
        // fall back to sample data
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!editor && !info && menuFor === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setEditor(null);
        setInfo(null);
        setMenuFor(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [editor, info, menuFor]);

  function persist(next: NoShowAppointment[]) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // storage unavailable
    }
  }

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const dayRows = useMemo(() => rows.filter((a) => a.date === day), [rows, day]);
  const services = useMemo(
    () => [...new Set(rows.map((a) => a.service))],
    [rows],
  );
  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      All: dayRows.length,
      "No-Show": 0,
      Cancelled: 0,
    };
    dayRows.forEach((a) => {
      if (a.status === "No-Show" || a.status === "Cancelled") {
        counts[a.status] = (counts[a.status] ?? 0) + 1;
      }
    });
    return counts;
  }, [dayRows]);

  const effectiveServiceFilter = services.includes(serviceFilter)
    ? serviceFilter
    : "All Services";

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const list = dayRows.filter(
      (a) =>
        (statusFilter === "All" || a.status === statusFilter) &&
        (staffFilter === "All Staff" || a.staff === staffFilter) &&
        (effectiveServiceFilter === "All Services" || a.service === effectiveServiceFilter) &&
        (statusSelect === "All Status" || a.status === statusSelect) &&
        (resourceFilter === "All Resources" || a.resource === resourceFilter) &&
        (!q ||
          [a.customer, a.service, a.staff, a.phone, a.resource, a.reason ?? ""]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    );
    return [...list].sort((a, b) =>
      sortAsc
        ? minutesOf(a.time) - minutesOf(b.time)
        : minutesOf(b.time) - minutesOf(a.time),
    );
  }, [dayRows, statusFilter, staffFilter, effectiveServiceFilter, statusSelect, resourceFilter, query, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = filtered.slice(
    (currentPage - 1) * rowsPerPage,
    currentPage * rowsPerPage,
  );
  const selectedRow = useMemo(
    () => rows.find((a) => a.id === selected) ?? null,
    [rows, selected],
  );

  function selectRow(id: number) {
    setSelected(id);
    setMenuFor(null);
    if (window.innerWidth < 920) {
      detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function setDayAndReset(next: string) {
    setDay(next);
    setSelected(null);
    setPage(1);
  }

  function openEditor(mode: EditorState["mode"], row: NoShowAppointment | null = null) {
    setEditor({
      mode,
      id: row?.id ?? null,
      customer: row?.customer ?? "",
      service: row?.service ?? "",
      staff: row?.staff ?? "Aman",
      resource: row?.resource ?? "Chair C1",
      date: row?.date ?? day,
      start: row?.time ?? "10:00",
      duration: row?.duration ?? 30,
      amount: row?.amount ?? 0,
      status: row?.status ?? "Cancelled",
      reason: row?.reason ?? "",
      notes: row?.notes ?? "",
    });
    setMenuFor(null);
  }

  function saveEditor(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const form = new FormData(event.currentTarget);
    const entry: NoShowAppointment = {
      id: editor.id ?? Math.max(0, ...rows.map((a) => a.id)) + 1,
      time: String(form.get("start") ?? "10:00"),
      customer: String(form.get("customer") ?? ""),
      phone: selectedRow?.phone ?? "+91 98765 43210",
      avatar: CUSTOMER_AVATARS[String(form.get("customer") ?? "")],
      service: String(form.get("service") ?? ""),
      staff: String(form.get("staff") ?? "Aman"),
      role: "Stylist",
      resource: String(form.get("resource") ?? "Chair C1"),
      duration: Number(form.get("duration")),
      amount: Number(form.get("amount")),
      status: String(form.get("status") ?? "Cancelled") as NoShowStatus,
      date: String(form.get("date") ?? day),
      notes: String(form.get("notes") ?? ""),
      reason: String(form.get("reason") ?? ""),
    };
    const previous = rows.find((a) => a.id === editor.id);
    if (previous) {
      entry.phone = previous.phone;
      entry.avatar = previous.avatar;
      entry.role = previous.role;
    }
    const next = previous
      ? rows.map((a) => (a.id === entry.id ? entry : a))
      : [...rows, entry];
    setRows(next);
    persist(next);
    setDay(entry.date);
    setSelected(entry.id);
    setEditor(null);
    showToast("Entry saved in this browser.");
  }

  function handleRowAction(action: string, row: NoShowAppointment) {
    setSelected(row.id);
    setMenuFor(null);
    if (action === "edit") openEditor("Edit Entry", row);
    if (action === "view") selectRow(row.id);
    if (action === "cancel") {
      if (!window.confirm(`Remove this entry for ${row.customer}?`)) return;
      const next = rows.filter((a) => a.id !== row.id);
      setRows(next);
      persist(next);
      showToast("Entry removed.");
    }
  }

  function exportCsv() {
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [
      ["Time", "Customer", "Phone", "Service", "Staff", "Resource", "Duration", "Amount", "Status", "Reason"],
      ...filtered.map((a) => [a.time, a.customer, a.phone, a.service, a.staff, a.resource, a.duration, a.amount, a.status, a.reason ?? ""]),
    ]
      .map((row) => row.map(quote).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `salondesk-noshow-${day}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("No-Show & Cancellation list exported.");
  }

  function openDatePicker() {
    try {
      datePickerRef.current?.showPicker();
    } catch {
      setInfo({
        title: "Choose a date",
        text: "Use the previous and next date buttons to navigate.",
      });
    }
  }

  const dateText = dateLabel(day);
  const allChecked = pagedRows.length > 0 && pagedRows.every((a) => checked.has(a.id));

  function toggleAll() {
    setChecked((current) => {
      const next = new Set(current);
      if (allChecked) pagedRows.forEach((a) => next.delete(a.id));
      else pagedRows.forEach((a) => next.add(a.id));
      return next;
    });
  }

  function toggleOne(id: number) {
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // -------------------------------------------------------------------------
  // Render helpers
  // -------------------------------------------------------------------------

  function renderDetail() {
    const a = selectedRow;
    if (!a) {
      return <div className="list-empty">Select an entry to view its details.</div>;
    }
    const isKnown = a.id === KNOWN_CUSTOMER_ID;
    const facts = [
      { icon: <Calendar aria-hidden="true" />, text: dateLabel(a.date) },
      {
        icon: <Clock aria-hidden="true" />,
        text: `${formatTime(minutesOf(a.time))} – ${formatTime(minutesOf(a.time) + a.duration)} (${a.duration} minutes)`,
      },
      { icon: <ScissorsIcon />, text: a.service },
      { icon: <Users aria-hidden="true" />, text: `Assigned to: ${a.staff} (${a.role})` },
      { icon: <DoorOpen aria-hidden="true" />, text: `Chair: ${a.resource.replace(/^Chair /, "")}` },
    ];
    const summary = [
      { icon: <CalendarDays aria-hidden="true" />, label: "Total Visits", value: isKnown ? KNOWN_CUSTOMER.visits : "—" },
      { icon: <IndianRupee aria-hidden="true" />, label: "Total Spend", value: isKnown ? KNOWN_CUSTOMER.spend : "—" },
      { icon: <Clock aria-hidden="true" />, label: "Last Visit", value: isKnown ? KNOWN_CUSTOMER.lastVisit : "—" },
      { icon: <Star aria-hidden="true" />, label: "Loyalty Points", value: isKnown ? KNOWN_CUSTOMER.points : "—" },
    ];
    return (
      <>
        <div className="list-customer">
          {a.avatar ? (
            <img src={a.avatar} alt={a.customer} />
          ) : (
            <span className="list-initials">{initials(a.customer)}</span>
          )}
          <div className="list-customer-info">
            <h3>{a.customer}</h3>
            <p><Phone aria-hidden="true" /> {a.phone}</p>
          </div>
          <div className="list-contact-actions">
            <button type="button" aria-label="Call" onClick={() => setInfo({ title: "Call", text: `Sample contact: ${a.phone}. Connect your real communication service to enable this action.` })}><Phone aria-hidden="true" /></button>
            <button type="button" aria-label="WhatsApp" className="whatsapp" onClick={() => setInfo({ title: "WhatsApp", text: `Sample contact: ${a.phone}.` })}><MessageSquare aria-hidden="true" /></button>
            <button type="button" aria-label="Message" onClick={() => setInfo({ title: "Message", text: `Sample contact: ${a.phone}.` })}><MessageCircle aria-hidden="true" /></button>
          </div>
        </div>

        <div className="list-facts">
          {facts.map((fact, i) => <div key={i}>{fact.icon}<span>{fact.text}</span></div>)}
          <div className="ok">
            <CircleCheck aria-hidden="true" />
            <span>Reason:&nbsp;<b>{a.reason || "—"}</b></span>
          </div>
          <div className="ok">
            <CircleCheck aria-hidden="true" />
            <span>Status:&nbsp;<b className={`list-status ${a.status.toLowerCase()}`}>{a.status}</b></span>
          </div>
        </div>

        <div className="list-detail-actions">
          <button type="button" className="primary" onClick={() => openEditor("Edit Entry", a)}><Pencil aria-hidden="true" /> Edit Entry</button>
          <button type="button" onClick={() => setInfo({ title: "Reschedule", text: "Use the date and time controls in the editor to reschedule this entry." })}><CalendarDays aria-hidden="true" /> Reschedule</button>
          <button type="button" onClick={() => handleRowAction("cancel", a)}><X aria-hidden="true" /> Remove Entry</button>
        </div>

        <div className="list-divider" />
        <h3 className="list-summary-title">Customer Summary</h3>
        <div className="list-summary-grid">
          {summary.map((s) => (
            <div className="list-summary-box" key={s.label}>
              <div className="symbol">{s.icon}</div>
              <div><span>{s.label}</span><strong>{s.value}</strong></div>
            </div>
          ))}
        </div>
        <div className="list-divider" style={{ margin: "0.6875em 0 0.5em" }} />
        <label className="list-notes-title" htmlFor="list-notes"><MessageCircle aria-hidden="true" /> Notes</label>
        <textarea
          id="list-notes"
          className="list-notes"
          placeholder="Add notes…"
          value={a.notes}
          onChange={(event) => {
            const next = rows.map((item) => (item.id === a.id ? { ...item, notes: event.target.value } : item));
            setRows(next);
            persist(next);
          }}
        />
      </>
    );
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="appointments-noshow-page">
      <input
        ref={datePickerRef}
        type="date"
        value={day}
        onChange={(event) => event.target.value && setDayAndReset(event.target.value)}
        style={{ position: "absolute", width: 1, opacity: 0, pointerEvents: "none" }}
        tabIndex={-1}
        aria-hidden="true"
      />

      <div className="list-page-head">
        <div>
          <h1>No-Show &amp; Cancellations</h1>
          <p>Track and manage cancelled appointments and no-shows.</p>
        </div>
        <div className="list-head-actions">
          <button type="button" className="primary" onClick={() => openEditor("New Entry")}><Plus className="size-4" aria-hidden="true" /> Add Entry</button>
          <button type="button" onClick={exportCsv}><Download className="size-4" aria-hidden="true" /> Export</button>
        </div>
      </div>

      <AppointmentsSubNav />

      <div className="list-workspace">
        <section className="list-panel">
          <div className="list-toolbar-top">
            <div className="list-date-controls">
              <button type="button" aria-label="Previous day" onClick={() => setDayAndReset(shiftDate(day, -1))}><ChevronLeft className="size-4" aria-hidden="true" /></button>
              <button type="button" className="date-label" onClick={openDatePicker}><CalendarDays className="size-4" aria-hidden="true" /> {dateText}</button>
              <button type="button" aria-label="Next day" onClick={() => setDayAndReset(shiftDate(day, 1))}><ChevronRight className="size-4" aria-hidden="true" /></button>
            </div>
            <div className="list-status-chips">
              {(["All", "No-Show", "Cancelled"] as StatusFilter[]).map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className={`status-chip ${chip === "All" ? "all" : chip.toLowerCase()} ${statusFilter === chip ? "active" : ""}`}
                  onClick={() => { setStatusFilter(chip); setPage(1); }}
                >
                  {chip} <span>{statusCounts[chip] ?? 0}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="list-toolbar-filters">
            <label className="list-filter"><Users aria-hidden="true" /><select aria-label="Filter staff" value={staffFilter} onChange={(e) => setStaffFilter(e.target.value)}><option>All Staff</option>{STAFF_OPTIONS.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label className="list-filter"><SlidersHorizontal aria-hidden="true" /><select aria-label="Filter service" value={effectiveServiceFilter} onChange={(e) => setServiceFilter(e.target.value)}><option>All Services</option>{services.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label className="list-filter"><CircleCheck aria-hidden="true" /><select aria-label="Filter status" value={statusSelect} onChange={(e) => setStatusSelect(e.target.value)}><option>All Status</option>{STATUS_OPTIONS.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label className="list-filter"><DoorOpen aria-hidden="true" /><select aria-label="Filter resource" value={resourceFilter} onChange={(e) => setResourceFilter(e.target.value)}><option>All Resources</option>{RESOURCE_OPTIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
            <label className="list-search"><Search aria-hidden="true" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by customer name, mobile, or service..." aria-label="Search no-show &amp; cancellations" /></label>
          </div>

          <div className="list-table-wrap">
            <table className="list-table">
              <thead>
                <tr>
                  <th className="check-cell"><input type="checkbox" aria-label="Select all entries" checked={allChecked} onChange={toggleAll} /></th>
                  <th><button type="button" className="sort-button" onClick={() => setSortAsc((v) => !v)}>Time <ArrowUpDown aria-hidden="true" /></button></th>
                  <th>Customer</th>
                  <th>Service(s)</th>
                  <th>Staff</th>
                  <th>Resource</th>
                  <th>Duration</th>
                  <th>Amount (₹)</th>
                  <th>Status</th>
                  <th>Reason</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((a) => (
                  <tr key={a.id} className={selected === a.id ? "selected" : ""} onClick={() => selectRow(a.id)}>
                    <td className="check-cell" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${a.customer}`} checked={checked.has(a.id)} onChange={() => toggleOne(a.id)} /></td>
                    <td className="time-cell">{formatTime(minutesOf(a.time))}</td>
                    <td>
                      <div className="person-cell">
                        {a.avatar ? <img src={a.avatar} alt="" /> : <span className="avatar-fallback">{initials(a.customer)}</span>}
                        <span><b>{a.customer}</b><small>{a.phone}</small></span>
                      </div>
                    </td>
                    <td>{a.service}</td>
                    <td>
                      <div className="person-cell">
                        <img src={STAFF_AVATARS[a.staff]} alt="" />
                        <span><b>{a.staff}</b><small>{a.role}</small></span>
                      </div>
                    </td>
                    <td>{a.resource}</td>
                    <td>{a.duration} min</td>
                    <td className="amount-cell">₹{a.amount.toLocaleString("en-IN")}</td>
                    <td><span className={`list-status ${a.status.toLowerCase()}`}>{a.status}</span></td>
                    <td className="reason-cell">{a.reason || "—"}</td>
                    <td className="actions-cell" onClick={(e) => e.stopPropagation()}>
                      <button type="button" aria-label={`Edit ${a.customer}`} onClick={() => openEditor("Edit Entry", a)}><Pencil aria-hidden="true" /></button>
                      <button type="button" aria-label={`View ${a.customer}`} onClick={() => selectRow(a.id)}><Eye aria-hidden="true" /></button>
                      <div className="row-menu-wrap">
                        <button type="button" aria-label="More actions" aria-expanded={menuFor === a.id} onClick={() => setMenuFor(menuFor === a.id ? null : a.id)}><MoreHorizontal aria-hidden="true" /></button>
                        {menuFor === a.id && (
                          <div className="row-menu" role="menu">
                            <button type="button" role="menuitem" onClick={() => handleRowAction("view", a)}><Eye aria-hidden="true" /> View details</button>
                            <button type="button" role="menuitem" onClick={() => handleRowAction("edit", a)}><Pencil aria-hidden="true" /> Edit entry</button>
                            <button type="button" role="menuitem" onClick={() => handleRowAction("cancel", a)}><X aria-hidden="true" /> Remove entry</button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pagedRows.length === 0 && <div className="list-empty">No no-show or cancellation entries for this day.</div>}
          </div>

          <div className="list-pagination">
            <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} entries</span>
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

        <aside className="list-detail-panel" ref={detailRef}>
          <div className="list-detail-header"><h2>Entry Details</h2><button type="button" aria-label="Close details" onClick={() => setSelected(null)}><X className="size-5" aria-hidden="true" /></button></div>
          <div className="list-detail-body">{renderDetail()}</div>
        </aside>
      </div>

      {/* Editor dialog */}
      {editor && (
        <div className="list-dialog-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setEditor(null); }}>
          <div className="list-dialog" role="dialog" aria-modal="true" aria-labelledby="list-editor-title">
            <button type="button" className="dialog-close" aria-label="Close" onClick={() => setEditor(null)}><X className="size-5" aria-hidden="true" /></button>
            <h2 id="list-editor-title">{editor.mode}</h2>
            <form className="list-form" onSubmit={saveEditor}>
              <label>Customer name<input name="customer" required placeholder="Full name" defaultValue={editor.customer} /></label>
              <label>Service<input name="service" required placeholder="e.g. Haircut" defaultValue={editor.service} /></label>
              <div className="form-grid">
                <label>Staff<select name="staff" defaultValue={editor.staff}>{STAFF_OPTIONS.map((s) => <option key={s}>{s}</option>)}</select></label>
                <label>Resource<select name="resource" defaultValue={editor.resource}>{RESOURCE_OPTIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
              </div>
              <div className="form-grid">
                <label>Date<input name="date" type="date" required defaultValue={editor.date} /></label>
                <label>Start time<input name="start" type="time" min="10:00" max="18:30" required defaultValue={editor.start} /></label>
              </div>
              <div className="form-grid">
                <label>Duration (minutes)<input name="duration" type="number" min={15} max={540} step={15} required defaultValue={editor.duration} /></label>
                <label>Amount (₹)<input name="amount" type="number" min={0} step={1} required defaultValue={editor.amount} /></label>
              </div>
              <label>Status<select name="status" defaultValue={editor.status}>{STATUS_OPTIONS.map((s) => <option key={s}>{s}</option>)}</select></label>
              <label>Reason<select name="reason" defaultValue={editor.reason}>{REASON_OPTIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
              <label>Notes<textarea name="notes" rows={2} defaultValue={editor.notes} /></label>
              <div className="form-actions"><button type="button" onClick={() => setEditor(null)}>Cancel</button><button type="submit" className="primary">Save Entry</button></div>
            </form>
          </div>
        </div>
      )}

      {/* Info dialog */}
      {info && (
        <div className="list-dialog-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setInfo(null); }}>
          <div className="list-dialog" role="dialog" aria-modal="true" aria-labelledby="list-info-title">
            <button type="button" className="dialog-close" aria-label="Close" onClick={() => setInfo(null)}><X className="size-5" aria-hidden="true" /></button>
            <h2 id="list-info-title">{info.title}</h2>
            <p>{info.text}</p>
            <div className="form-actions"><button type="button" className="primary" onClick={() => setInfo(null)}>Close</button></div>
          </div>
        </div>
      )}

      {toast && <div className="list-toast" role="status">{toast}</div>}
    </div>
  );
}

function ScissorsIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M8.12 8.12 20 20M8.12 15.88 20 4" />
    </svg>
  );
}

export default AppointmentsNoShowPage;