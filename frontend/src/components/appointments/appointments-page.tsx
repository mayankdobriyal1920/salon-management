"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bed,
  Calendar,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
  DoorOpen,
  IndianRupee,
  MessageCircle,
  MessageSquare,
  Pencil,
  PersonWalking,
  Phone,
  Scissors,
  Search,
  SlidersHorizontal,
  Star,
  Users,
  X,
} from "lucide-react";
import { AppointmentsPageHeader } from "./appointments-page-header";
import "../../styles/appointments.css";

// ---------------------------------------------------------------------------
// Types & sample data (mirrors desktop/Appointments/salondesk-appointments-dashboard.html)
// ---------------------------------------------------------------------------

type AppointmentStatus =
  | "Confirmed"
  | "Waiting"
  | "Completed"
  | "Cancelled"
  | "No-show"
  | "Blocked";

type EventColor =
  | "violet"
  | "yellow"
  | "mint"
  | "pink"
  | "blue"
  | "lilac"
  | "lightgreen"
  | "blocked";

interface Appointment {
  id: number;
  customer: string;
  service: string;
  staff: string;
  start: string; // "HH:MM" 24h
  duration: number; // minutes
  color: EventColor;
  check: boolean;
  date: string; // "YYYY-MM-DD"
  status: AppointmentStatus;
  notes: string;
}

type TabName = "Calendar" | "List View" | "Waiting List" | "No-Show & Cancellations";
type ViewName = "Day" | "Week" | "Staff" | "Resource";
type EditorMode =
  | "New Appointment"
  | "Edit Appointment"
  | "Reschedule"
  | "Walk-in"
  | "Block Time";

const BASE_DATE = "2026-12-15";
const STORAGE_KEY = "salondesk-appointments-v1";

// Grid: 19 half-hour rows from 10:00 AM (600) to 7:30 PM (1170).
const GRID_START = 600;
const GRID_ROWS = 19;
const GRID_SPAN = GRID_ROWS * 30; // 570 minutes
const CLOSE_MINUTES = 1140; // appointments must end by 7:00 PM

// The design mock pins the "now" line at 2:15 PM on the demo day.
const NOW_LABEL = "02:15 PM";
const NOW_MINUTES = 14 * 60 + 15;

const STAFF: Array<{ name: string; role: string }> = [
  { name: "Aman", role: "Stylist" },
  { name: "Neha", role: "Colourist" },
  { name: "Raj", role: "Stylist" },
  { name: "Pooja", role: "Therapist" },
  { name: "Room 1", role: "Spa" },
];

const STAFF_AVATARS: Record<string, string> = {
  Aman: "/appointments/aman.png",
  Neha: "/appointments/neha.png",
  Raj: "/appointments/raj.png",
  Pooja: "/appointments/pooja.png",
};

const INITIAL_APPOINTMENTS: Appointment[] = [
  ["Rohit Verma", "Haircut + Beard Trim", "Aman", "10:00", 45, "violet", true],
  ["Priya Sharma", "Hair Colour", "Neha", "10:30", 90, "yellow", true],
  ["Vikas Jain", "Haircut", "Raj", "11:00", 30, "mint", true],
  ["Sneha Gupta", "Facial", "Pooja", "11:30", 60, "pink", true],
  ["Spa Therapy", "(Arjun Mehra)", "Room 1", "12:00", 60, "mint", true],
  ["Karan Mehta", "Haircut", "Aman", "13:30", 30, "mint", false],
  ["Megha Desai", "Hair Colour + Treatment", "Neha", "14:00", 90, "blue", false],
  ["Aditya Roy", "Beard Trim", "Raj", "15:00", 30, "yellow", false],
  ["Ritika Malhotra", "Facial + Cleanup", "Pooja", "15:30", 60, "blue", false],
  ["Ankit Singh", "Haircut + Styling", "Aman", "16:00", 45, "violet", false],
  ["Body Massage", "(Nikhil Verma)", "Room 1", "16:00", 60, "pink", false],
  ["Simran Kaur", "Highlights", "Neha", "17:00", 60, "lilac", false],
  ["Walk-in", "Haircut", "Raj", "17:30", 30, "lightgreen", false],
  ["Walk-in", "Haircut", "Aman", "18:00", 30, "pink", false],
  ["Anjali Singh", "De-Tan Facial", "Pooja", "18:00", 60, "violet", false],
].map((row, index) => {
  const [customer, service, staff, start, duration, color, check] = row as [
    string,
    string,
    string,
    string,
    number,
    EventColor,
    boolean,
  ];
  return {
    id: index + 1,
    customer,
    service,
    staff,
    start,
    duration,
    color,
    check,
    date: BASE_DATE,
    status: customer === "Walk-in" ? "Waiting" : "Confirmed",
    notes:
      index === 6
        ? "Prefers ammonia-free colour. Follow up for next hair treatment in 4 weeks."
        : "",
  };
});

// Megha Desai (id 7) is the sample "known customer" with contact + loyalty data.
const KNOWN_CUSTOMER_ID = 7;
const KNOWN_CUSTOMER = {
  phone: "+91 98765 43210",
  avatar: "/appointments/megha-desai.png",
  chair: "C2",
  visits: "12",
  spend: "₹24,600",
  lastVisit: "10 Dec 2026",
  points: "1,250",
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function formatTime(totalMinutes: number, ampm = true): string {
  const h = Math.floor(totalMinutes / 60) % 24;
  const base =
    String(h % 12 || 12).padStart(2, "0") +
    ":" +
    String(totalMinutes % 60).padStart(2, "0");
  return ampm ? `${base} ${h >= 12 ? "PM" : "AM"}` : base;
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

function staffRole(name: string): string {
  return STAFF.find((s) => s.name === name)?.role ?? "";
}

// ---------------------------------------------------------------------------
// Editor form state
// ---------------------------------------------------------------------------

interface EditorState {
  mode: EditorMode;
  id: number | null;
  customer: string;
  service: string;
  staff: string;
  date: string;
  start: string;
  duration: number;
  status: AppointmentStatus;
  notes: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function AppointmentsPage() {
  const [appointments, setAppointments] = useState<Appointment[]>(
    INITIAL_APPOINTMENTS,
  );
  const [day, setDay] = useState(BASE_DATE);
  const [selected, setSelected] = useState<number | null>(KNOWN_CUSTOMER_ID);
  const [activeTab, setActiveTab] = useState<TabName>("Calendar");
  const [activeView, setActiveView] = useState<ViewName>("Day");
  const [query, setQuery] = useState("");
  const [staffFilter, setStaffFilter] = useState("All Staff");
  const [serviceFilter, setServiceFilter] = useState("All Services");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [info, setInfo] = useState<{ title: string; text: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const datePickerRef = useRef<HTMLInputElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const rescheduleFocusRef = useRef<HTMLInputElement>(null);

  // Hydrate from localStorage after mount (kept out of the first render so
  // server and client markup match).
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored && active) setAppointments(JSON.parse(stored) as Appointment[]);
      } catch {
        // corrupted storage — fall back to the sample data
      }
    });
    return () => {
      active = false;
    };
  }, []);

  function persist(next: Appointment[]) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // storage unavailable — keep in-memory state only
    }
  }

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  // Close dialogs on Escape.
  useEffect(() => {
    if (!editor && !info) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setEditor(null);
        setInfo(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [editor, info]);

  // Focus the date field when the editor opens in Reschedule mode.
  useEffect(() => {
    if (editor?.mode === "Reschedule") rescheduleFocusRef.current?.focus();
  }, [editor]);

  // Reset a service filter that no longer matches any appointment.
  const services = useMemo(
    () => [...new Set(appointments.map((a) => a.service))],
    [appointments],
  );
  // If a filtered service disappears, fall back to "All Services" without
  // mutating state inside an effect.
  const effectiveServiceFilter = services.includes(serviceFilter)
    ? serviceFilter
    : "All Services";

  // -------------------------------------------------------------------------
  // Filtering & selection
  // -------------------------------------------------------------------------

  const matches = useMemo(() => {
    const q = query.toLowerCase().trim();
    return (a: Appointment) =>
      (staffFilter.includes("All") ? true : a.staff === staffFilter) &&
      (effectiveServiceFilter === "All Services" ||
        a.service === effectiveServiceFilter) &&
      (statusFilter === "All Status" || a.status === statusFilter) &&
      (!q ||
        [a.customer, a.service, a.staff, a.status].join(" ")
          .toLowerCase()
          .includes(q));
  }, [query, staffFilter, effectiveServiceFilter, statusFilter]);

  const activeRecords = useMemo(() => {
    let rows = appointments.filter((a) => a.date === day && matches(a));
    if (activeTab === "Waiting List") {
      rows = rows.filter((a) => a.status === "Waiting");
    } else if (activeTab === "No-Show & Cancellations") {
      rows = rows.filter((a) =>
        ["Cancelled", "No-show"].includes(a.status),
      );
    } else if (activeTab === "Calendar") {
      rows = rows.filter(
        (a) => !["Cancelled", "No-show"].includes(a.status),
      );
    }
    return [...rows].sort((a, b) => a.start.localeCompare(b.start));
  }, [appointments, day, matches, activeTab]);

  const visibleStaff = useMemo(() => {
    if (activeView === "Resource") return STAFF.filter((s) => s.name === "Room 1");
    if (activeView === "Staff") return STAFF.slice(0, 4);
    return STAFF;
  }, [activeView]);

  const selectedAppointment = useMemo(
    () => appointments.find((a) => a.id === selected) ?? null,
    [appointments, selected],
  );

  function selectEvent(id: number) {
    setSelected(id);
    if (window.innerWidth < 920) {
      detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function setDayAndReset(next: string) {
    setDay(next);
    setSelected(null);
  }

  // -------------------------------------------------------------------------
  // Editor
  // -------------------------------------------------------------------------

  function openEditor(
    mode: EditorMode,
    appointment: Appointment | null = null,
    staff?: string,
    time?: string,
  ) {
    setEditor({
      mode,
      id: appointment?.id ?? null,
      customer:
        appointment?.customer ??
        (mode === "Walk-in" ? "Walk-in" : mode === "Block Time" ? "Blocked Time" : ""),
      service:
        appointment?.service ?? (mode === "Block Time" ? "Unavailable" : ""),
      staff: appointment?.staff ?? staff ?? "Aman",
      date: appointment?.date ?? day,
      start: appointment?.start ?? time ?? "10:00",
      duration: appointment?.duration ?? 30,
      status:
        appointment?.status ??
        (mode === "Walk-in"
          ? "Waiting"
          : mode === "Block Time"
            ? "Blocked"
            : "Confirmed"),
      notes: appointment?.notes ?? "",
    });
  }

  function saveEditor(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const form = new FormData(event.currentTarget);
    const entry: Appointment = {
      id: editor.id ?? Math.max(0, ...appointments.map((a) => a.id)) + 1,
      customer: String(form.get("customer") ?? ""),
      service: String(form.get("service") ?? ""),
      staff: String(form.get("staff") ?? "Aman"),
      date: String(form.get("date") ?? day),
      start: String(form.get("start") ?? "10:00"),
      duration: Number(form.get("duration")),
      color: "violet",
      check: false,
      status: String(form.get("status") ?? "Confirmed") as AppointmentStatus,
      notes: String(form.get("notes") ?? ""),
    };

    if (minutesOf(entry.start) + entry.duration > CLOSE_MINUTES) {
      showToast("Appointment must end by 7:00 PM.");
      return;
    }

    const overlapping = appointments.some(
      (a) =>
        a.id !== editor.id &&
        a.date === entry.date &&
        a.staff === entry.staff &&
        !["Cancelled", "No-show"].includes(a.status) &&
        minutesOf(entry.start) < minutesOf(a.start) + a.duration &&
        minutesOf(a.start) < minutesOf(entry.start) + entry.duration,
    );
    if (overlapping && !["Cancelled", "No-show"].includes(entry.status)) {
      showToast("This staff member or resource already has a booking at that time.");
      return;
    }

    const previous = appointments.find((a) => a.id === editor.id);
    entry.color =
      entry.status === "Blocked"
        ? "blocked"
        : (previous?.color ??
          (entry.status === "Waiting" ? "lightgreen" : "violet"));
    entry.check = previous?.check ?? false;

    const next = previous
      ? appointments.map((a) => (a.id === entry.id ? entry : a))
      : [...appointments, entry];

    setAppointments(next);
    persist(next);
    setDay(entry.date);
    setSelected(entry.id);
    setActiveTab("Calendar");
    setEditor(null);
    showToast("Appointment saved in this browser.");
  }

  // -------------------------------------------------------------------------
  // Detail actions
  // -------------------------------------------------------------------------

  function updateSelected(patch: Partial<Appointment>, message: string) {
    if (!selectedAppointment) return;
    const next = appointments.map((a) =>
      a.id === selectedAppointment.id ? { ...a, ...patch } : a,
    );
    setAppointments(next);
    persist(next);
    showToast(message);
  }

  function handleDetailAction(action: string) {
    if (!selectedAppointment) return;
    if (action === "edit" || action === "reschedule") {
      openEditor(
        action === "edit" ? "Edit Appointment" : "Reschedule",
        selectedAppointment,
      );
      return;
    }
    if (action === "cancel") {
      if (!window.confirm("Cancel this appointment?")) return;
      updateSelected({ status: "Cancelled" }, "Appointment cancelled.");
    }
    if (action === "complete") {
      updateSelected({ status: "Completed" }, "Appointment marked as completed.");
    }
  }

  function handleContact(contact: string) {
    setInfo({
      title: contact,
      text:
        selectedAppointment?.id === KNOWN_CUSTOMER_ID
          ? "Sample contact: +91 98765 43210. Connect your real communication service to enable this action."
          : "No phone number is provided for this sample customer.",
    });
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

  // -------------------------------------------------------------------------
  // Export
  // -------------------------------------------------------------------------

  function exportCsv() {
    const quote = (value: unknown) =>
      `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [
      ["Date", "Start", "Customer", "Service", "Staff", "Duration", "Status", "Notes"],
      ...activeRecords.map((a) => [
        a.date,
        a.start,
        a.customer,
        a.service,
        a.staff,
        a.duration,
        a.status,
        a.notes,
      ]),
    ]
      .map((row) => row.map(quote).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `salondesk-appointments-${day}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Appointment list exported.");
  }

  // -------------------------------------------------------------------------
  // Rendering helpers
  // -------------------------------------------------------------------------

  const dateText = dateLabel(day);

  function eventStyle(a: Appointment): React.CSSProperties {
    const top = ((minutesOf(a.start) - GRID_START) / GRID_SPAN) * 100;
    const height = Math.max((a.duration / GRID_SPAN) * 100, 10.3);
    return { top: `${top}%`, height: `${height}%` };
  }

  function renderEvent(a: Appointment) {
    const isWalkIn = a.customer === "Walk-in";
    return (
      <button
        key={a.id}
        type="button"
        aria-label={`${a.customer} ${a.service} ${formatTime(minutesOf(a.start))}`}
        className={`appointments-event ${a.color} ${
          selected === a.id ? "selected" : ""
        } ${a.status === "Cancelled" ? "cancelled" : ""}`}
        style={eventStyle(a)}
        onClick={(event) => {
          event.stopPropagation();
          selectEvent(a.id);
        }}
      >
        {isWalkIn && (
          <PersonWalking
            className={`appointments-walk ${a.color === "lightgreen" ? "green" : ""}`}
            aria-hidden="true"
          />
        )}
        <strong>{a.customer}</strong>
        <span>{a.service}</span>
        <div>
          {formatTime(minutesOf(a.start), false)} –{" "}
          {formatTime(minutesOf(a.start) + a.duration, false)} ({a.duration}m)
        </div>
        {(a.check || a.status === "Completed") && (
          <span className="appointments-done">
            <Check aria-hidden="true" />
          </span>
        )}
      </button>
    );
  }

  function renderDayGrid() {
    // The now line sits in the grid body: header row (3em) + fraction of the
    // 36.125em body.
    const nowTop =
      3 + ((NOW_MINUTES - GRID_START) / GRID_SPAN) * 36.125;
    return (
      <div
        className="appointments-calendar"
        style={{
          gridTemplateColumns: `5.4375em repeat(${visibleStaff.length}, minmax(0, 1fr))`,
        }}
      >
        <div className="appointments-staff-head">Time</div>
        {visibleStaff.map((member) => (
          <div className="appointments-staff-head" key={member.name}>
            {STAFF_AVATARS[member.name] ? (
              <img src={STAFF_AVATARS[member.name]} alt="" />
            ) : (
              <span className="appointments-room-icon">
                <Bed className="size-5" aria-hidden="true" />
              </span>
            )}
            <div>
              <strong>{member.name}</strong>
              <p>{member.role}</p>
            </div>
          </div>
        ))}

        <div className="appointments-time-col">
          {Array.from({ length: GRID_ROWS }, (_, i) => (
            <div key={i}>{formatTime(GRID_START + i * 30)}</div>
          ))}
        </div>

        {visibleStaff.map((member) => (
          <div
            className="appointments-lane"
            data-staff={member.name}
            key={member.name}
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              const row = Math.floor(
                ((event.clientY - rect.top) / rect.height) * GRID_ROWS,
              );
              const minutes =
                GRID_START +
                Math.max(0, Math.min(GRID_ROWS * 30 - 30, row * 30));
              const h = Math.floor(minutes / 60);
              const m = minutes % 60;
              openEditor(
                "New Appointment",
                null,
                member.name,
                `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
              );
            }}
          >
            {activeRecords
              .filter((a) => a.staff === member.name)
              .map(renderEvent)}
          </div>
        ))}

        {day === BASE_DATE && (
          <div
            className="appointments-now-line"
            style={{ top: `${nowTop}em` }}
            aria-hidden="true"
          >
            <span>{NOW_LABEL}</span>
          </div>
        )}
      </div>
    );
  }

  function renderListView() {
    return (
      <div className="appointments-list">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Customer</th>
              <th>Service</th>
              <th>Staff / Resource</th>
              <th>Duration</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {activeRecords.map((a) => (
              <tr
                key={a.id}
                data-appointment-id={a.id}
                tabIndex={0}
                onClick={() => selectEvent(a.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") selectEvent(a.id);
                }}
              >
                <td>{formatTime(minutesOf(a.start))}</td>
                <td>
                  <b>{a.customer}</b>
                </td>
                <td>{a.service}</td>
                <td>{a.staff}</td>
                <td>{a.duration}m</td>
                <td>
                  <span className={`appointments-status ${a.status.toLowerCase()}`}>
                    {a.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {activeRecords.length === 0 && (
          <div className="appointments-empty">No matching appointments.</div>
        )}
      </div>
    );
  }

  function renderWeekView() {
    const d = new Date(`${day}T12:00:00`);
    const monday = shiftDate(day, -((d.getDay() + 6) % 7));
    return (
      <div className="appointments-week">
        {Array.from({ length: 7 }, (_, i) => {
          const date = shiftDate(monday, i);
          const cards = appointments
            .filter(
              (a) =>
                a.date === date &&
                matches(a) &&
                !["Cancelled", "No-show"].includes(a.status),
            )
            .sort((a, b) => a.start.localeCompare(b.start));
          return (
            <section className="appointments-week-day" key={date}>
              <h3>{dateLabel(date).split(" ").slice(0, 3).join(" ")}</h3>
              {cards.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className="appointments-week-card"
                  onClick={() => selectEvent(a.id)}
                >
                  <b>
                    {formatTime(minutesOf(a.start))} {a.customer}
                  </b>
                  <br />
                  {a.service} · {a.staff}
                </button>
              ))}
            </section>
          );
        })}
      </div>
    );
  }

  function renderSchedule() {
    if (activeTab !== "Calendar") return renderListView();
    if (activeView === "Week") return renderWeekView();
    return renderDayGrid();
  }

  // -------------------------------------------------------------------------
  // Details panel
  // -------------------------------------------------------------------------

  function renderDetail() {
    const a = selectedAppointment;
    if (!a) {
      return (
        <div className="appointments-empty">
          Select an appointment to view its details.
        </div>
      );
    }

    const isKnown = a.id === KNOWN_CUSTOMER_ID;
    const phone = isKnown ? KNOWN_CUSTOMER.phone : "Not provided";
    const chair = isKnown
      ? KNOWN_CUSTOMER.chair
      : a.staff === "Room 1"
        ? "Room 1"
        : "Not assigned";

    const detailItems: Array<{ icon: React.ReactNode; text: string }> = [
      { icon: <Calendar aria-hidden="true" />, text: dateLabel(a.date) },
      {
        icon: <Clock aria-hidden="true" />,
        text: `${formatTime(minutesOf(a.start))} – ${formatTime(
          minutesOf(a.start) + a.duration,
        )} (${a.duration} minutes)`,
      },
      { icon: <Scissors aria-hidden="true" />, text: a.service },
      {
        icon: <Users aria-hidden="true" />,
        text: `Assigned to: ${a.staff}${staffRole(a.staff) ? ` (${staffRole(a.staff)})` : ""}`,
      },
      { icon: <DoorOpen aria-hidden="true" />, text: `Chair: ${chair}` },
    ];

    const summary: Array<{
      icon: React.ReactNode;
      label: string;
      value: string;
    }> = [
      {
        icon: <CalendarDays aria-hidden="true" />,
        label: "Total Visits",
        value: isKnown ? KNOWN_CUSTOMER.visits : "—",
      },
      {
        icon: <IndianRupee aria-hidden="true" />,
        label: "Total Spend",
        value: isKnown ? KNOWN_CUSTOMER.spend : "—",
      },
      {
        icon: <Clock aria-hidden="true" />,
        label: "Last Visit",
        value: isKnown ? KNOWN_CUSTOMER.lastVisit : "—",
      },
      {
        icon: <Star aria-hidden="true" />,
        label: "Loyalty Points",
        value: isKnown ? KNOWN_CUSTOMER.points : "—",
      },
    ];

    return (
      <>
        <div className="appointments-customer">
          {isKnown ? (
            <img src={KNOWN_CUSTOMER.avatar} alt={a.customer} />
          ) : (
            <span className="appointments-initials">
              {a.customer
                .split(" ")
                .map((s) => s[0])
                .slice(0, 2)
                .join("")}
            </span>
          )}
          <div>
            <h3>{a.customer}</h3>
            <p>
              <Phone aria-hidden="true" /> {phone}
            </p>
          </div>
          <div className="appointments-contact-actions">
            <button
              type="button"
              aria-label="Call"
              onClick={() => handleContact("Call")}
            >
              <Phone aria-hidden="true" />
            </button>
            <button
              type="button"
              className="appointments-whatsapp"
              aria-label="WhatsApp"
              onClick={() => handleContact("WhatsApp")}
            >
              <MessageSquare aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Message"
              onClick={() => handleContact("Message")}
            >
              <MessageCircle aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="appointments-details-list">
          {detailItems.map((item, index) => (
            <div key={index}>
              {item.icon}
              <span>{item.text}</span>
            </div>
          ))}
          <div className="appointments-status-ok">
            <CircleCheck aria-hidden="true" />
            <span>
              Status:&nbsp;
              <b className={`appointments-status ${a.status.toLowerCase()}`}>
                {a.status}
              </b>
            </span>
          </div>
        </div>

        <div className="appointments-detail-actions">
          <button
            type="button"
            className="appointments-primary"
            onClick={() => handleDetailAction("edit")}
          >
            <Pencil aria-hidden="true" /> Edit Appointment
          </button>
          <button type="button" onClick={() => handleDetailAction("reschedule")}>
            <CalendarDays aria-hidden="true" /> Reschedule
          </button>
          <button
            type="button"
            disabled={a.status === "Cancelled"}
            onClick={() => handleDetailAction("cancel")}
          >
            <X aria-hidden="true" /> Cancel
          </button>
          <button
            type="button"
            disabled={["Completed", "Cancelled"].includes(a.status)}
            onClick={() => handleDetailAction("complete")}
          >
            <Check aria-hidden="true" /> Mark as Completed
          </button>
        </div>

        <div className="appointments-divider" />
        <h3 className="appointments-summary-title">Customer Summary</h3>
        <div className="appointments-summary-grid">
          {summary.map((item) => (
            <div className="appointments-summary-box" key={item.label}>
              <div className="appointments-symbol">{item.icon}</div>
              <div>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
            </div>
          ))}
        </div>
        <div className="appointments-divider" style={{ margin: "0.6875em 0 0.5em" }} />
        <label className="appointments-notes-title" htmlFor="appointment-notes">
          <MessageCircle aria-hidden="true" /> Notes
        </label>
        <textarea
          id="appointment-notes"
          className="appointments-notes"
          placeholder="Add appointment notes…"
          value={a.notes}
          onChange={(event) => {
            const next = appointments.map((item) =>
              item.id === a.id ? { ...item, notes: event.target.value } : item,
            );
            setAppointments(next);
            persist(next);
          }}
        />
      </>
    );
  }

  // -------------------------------------------------------------------------
  // Page
  // -------------------------------------------------------------------------

  return (
    <div className="appointments-page">
      {/* Hidden date picker shared by the toolbar date buttons. */}
      <input
        ref={datePickerRef}
        type="date"
        value={day}
        onChange={(event) => event.target.value && setDayAndReset(event.target.value)}
        style={{ position: "absolute", width: 1, opacity: 0, pointerEvents: "none" }}
        tabIndex={-1}
        aria-hidden="true"
      />

      <div className="appointments-content">
        <AppointmentsPageHeader
          onNewAppointment={() => openEditor("New Appointment")}
          onWalkIn={() => openEditor("Walk-in")}
          onBlockTime={() => openEditor("Block Time")}
          onExport={exportCsv}
        />

        <div className="appointments-workspace">
          <section className="appointments-panel appointments-calendar-panel">
            <div className="appointments-toolbar">
              <div className="appointments-date-controls">
                <button
                  type="button"
                  aria-label="Previous day"
                  onClick={() =>
                    setDayAndReset(
                      shiftDate(day, activeView === "Week" && activeTab === "Calendar" ? -7 : -1),
                    )
                  }
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="appointments-date-label"
                  onClick={openDatePicker}
                >
                  <CalendarDays className="size-4" aria-hidden="true" />
                  <span>{dateText}</span>
                </button>
                <button
                  type="button"
                  aria-label="Next day"
                  onClick={() =>
                    setDayAndReset(
                      shiftDate(day, activeView === "Week" && activeTab === "Calendar" ? 7 : 1),
                    )
                  }
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </div>

              <div className="appointments-view-toggle">
                {(["Day", "Week", "Staff", "Resource"] as ViewName[]).map((view) => (
                  <button
                    key={view}
                    type="button"
                    className={activeView === view ? "active" : ""}
                    onClick={() => {
                      setActiveView(view);
                      setActiveTab("Calendar");
                    }}
                  >
                    {view}
                  </button>
                ))}
              </div>

              <div className="appointments-filters">
                <label className="appointments-inline-search">
                  <Search aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search appointments..."
                    aria-label="Search appointments"
                  />
                </label>
                <label className="appointments-filter">
                  <DoorOpen aria-hidden="true" />
                  <select
                    aria-label="Filter staff"
                    value={staffFilter}
                    onChange={(event) => setStaffFilter(event.target.value)}
                  >
                    <option>All Staff</option>
                    {STAFF.map((member) => (
                      <option key={member.name}>{member.name}</option>
                    ))}
                  </select>
                </label>
                <label className="appointments-filter">
                  <Users aria-hidden="true" />
                  <select
                    aria-label="Filter service"
                    value={effectiveServiceFilter}
                    onChange={(event) => setServiceFilter(event.target.value)}
                  >
                    <option>All Services</option>
                    {services.map((service) => (
                      <option key={service}>{service}</option>
                    ))}
                  </select>
                </label>
                <label className="appointments-filter">
                  <SlidersHorizontal aria-hidden="true" />
                  <select
                    aria-label="Filter status"
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                  >
                    <option>All Status</option>
                    {(
                      [
                        "Confirmed",
                        "Waiting",
                        "Completed",
                        "Cancelled",
                        "No-show",
                        "Blocked",
                      ] as AppointmentStatus[]
                    ).map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="appointments-schedule-scroll">{renderSchedule()}</div>
          </section>

          <aside className="appointments-panel appointments-detail" ref={detailRef}>
            <div className="appointments-detail-header">
              <h2>Appointment Details</h2>
              <button
                type="button"
                className="appointments-icon-button"
                id="closeDetail"
                aria-label="Close details"
                onClick={() => setSelected(null)}
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <div className="appointments-detail-body">{renderDetail()}</div>
          </aside>
        </div>
      </div>

      {/* Editor dialog */}
      {editor && (
        <div
          className="appointments-dialog-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setEditor(null);
          }}
        >
          <div
            className="appointments-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="appointment-editor-title"
          >
            <button
              type="button"
              className="appointments-dialog-close"
              aria-label="Close"
              onClick={() => setEditor(null)}
            >
              <X className="size-5" aria-hidden="true" />
            </button>
            <h2 id="appointment-editor-title">{editor.mode}</h2>
            <form className="appointments-form" onSubmit={saveEditor}>
              <label>
                Customer name
                <input
                  name="customer"
                  required
                  placeholder="Full name"
                  defaultValue={editor.customer}
                />
              </label>
              <label>
                Service
                <input
                  name="service"
                  required
                  placeholder="e.g. Haircut"
                  defaultValue={editor.service}
                />
              </label>
              <div className="appointments-form-grid">
                <label>
                  Staff / resource
                  <select name="staff" defaultValue={editor.staff}>
                    {STAFF.map((member) => (
                      <option key={member.name}>{member.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Date
                  <input
                    name="date"
                    type="date"
                    required
                    defaultValue={editor.date}
                    ref={editor.mode === "Reschedule" ? rescheduleFocusRef : undefined}
                  />
                </label>
              </div>
              <div className="appointments-form-grid">
                <label>
                  Start time
                  <input
                    name="start"
                    type="time"
                    min="10:00"
                    max="18:30"
                    required
                    defaultValue={editor.start}
                  />
                </label>
                <label>
                  Duration (minutes)
                  <input
                    name="duration"
                    type="number"
                    min={15}
                    max={540}
                    step={15}
                    required
                    defaultValue={editor.duration}
                  />
                </label>
              </div>
              <label>
                Status
                <select name="status" defaultValue={editor.status}>
                  {(
                    [
                      "Confirmed",
                      "Waiting",
                      "Completed",
                      "Cancelled",
                      "No-show",
                      "Blocked",
                    ] as AppointmentStatus[]
                  ).map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </label>
              <label>
                Notes
                <textarea name="notes" rows={2} defaultValue={editor.notes} />
              </label>
              <div className="appointments-form-actions">
                <button type="button" onClick={() => setEditor(null)}>
                  Cancel
                </button>
                <button type="submit" className="appointments-primary">
                  Save Appointment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Info dialog */}
      {info && (
        <div
          className="appointments-dialog-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setInfo(null);
          }}
        >
          <div
            className="appointments-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="info-dialog-title"
          >
            <button
              type="button"
              className="appointments-dialog-close"
              aria-label="Close"
              onClick={() => setInfo(null)}
            >
              <X className="size-5" aria-hidden="true" />
            </button>
            <h2 id="info-dialog-title">{info.title}</h2>
            <p>{info.text}</p>
            <div className="appointments-form-actions">
              <button
                type="button"
                className="appointments-primary"
                onClick={() => setInfo(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="appointments-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

export default AppointmentsPage;