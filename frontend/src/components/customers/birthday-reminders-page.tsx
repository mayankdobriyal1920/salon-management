"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  Calendar,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Gift,
  Layers,
  Mail,
  Megaphone,
  MessageCircle,
  MoreHorizontal,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Star,
  Users,
  X,
} from "lucide-react";
import { CustomersSubNav } from "./customers-page-header";
import "../../styles/birthday-reminders.css";

// ---------------------------------------------------------------------------
// Types & sample data — mirrors salondesk-birthday-reminders-dashboard.html
// ---------------------------------------------------------------------------

type LucideIcon = typeof Gift;
type ReminderStatus = "Due Today" | "Upcoming" | "Overdue" | "Completed";

interface BirthdayCustomer {
  id: number;
  name: string;
  phone: string;
  photo: string;
  date: string;
  age: number;
}

interface Reminder {
  id: number;
  type: string;
  notes: string;
  customer: string;
  date: string;
  time: string;
  status: ReminderStatus;
}

interface Draft {
  id: number;
  kind: string;
  customer: string;
  message: string;
  date: string;
}

interface BirthdayState {
  reminders: Reminder[];
  automations: boolean[];
  drafts: Draft[];
}

interface DialogField {
  label: string;
  name: string;
  value: string;
  type?: "text" | "date" | "time" | "textarea" | "select";
  required?: boolean;
  placeholder?: string;
  options?: string[];
  grid?: boolean;
}

interface EditorSpec {
  title: string;
  intro: string;
  fields: DialogField[];
  saveLabel: string;
  actions?: Array<{ label: string; disabled?: boolean; run: () => void }>;
  onSave: (values: Record<string, string>) => void;
}

interface RowMenuItem {
  label: string;
  icon: LucideIcon;
  run: () => void;
}

const STORAGE_KEY = "salondesk-birthday-reminders-v1";
const BASE_DATE = "2026-12-15";
const TABS = ["All", "Due Today", "Upcoming", "Overdue"];
const REMINDER_TYPES = [
  "Follow-up",
  "Birthday Wish",
  "Membership Renewal",
  "Package Expiry",
  "No-show Follow-up",
  "Re-engagement",
  "Appointment Reminder",
];
const STATUS_BASELINE: Record<string, number> = { All: 28, "Due Today": 6, Upcoming: 12, Overdue: 6, Completed: 4 };
const WEEK_BASELINE = 18;

const BIRTHDAYS: BirthdayCustomer[] = [
  { id: 1, name: "Priya Sharma", phone: "+91 97654 32109", photo: "/birthday/priya-sharma.png", date: "2026-12-17", age: 29 },
  { id: 2, name: "Rohit Verma", phone: "+91 91234 56780", photo: "/birthday/rohit-verma.png", date: "2026-12-20", age: 32 },
  { id: 3, name: "Sneha Gupta", phone: "+91 99887 66554", photo: "/birthday/sneha-gupta.png", date: "2026-12-24", age: 30 },
  { id: 4, name: "Karan Mehta", phone: "+91 90123 44556", photo: "/birthday/karan-mehta.png", date: "2026-12-27", age: 28 },
  { id: 5, name: "Megha Desai", phone: "+91 98765 43210", photo: "/birthday/megha-desai.png", date: "2027-01-02", age: 31 },
];

const INITIAL_REMINDERS: Reminder[] = [
  { id: 1, type: "Post Service Follow-up", notes: "Hair Colour", customer: "Neha Kapoor", date: "2026-12-15", time: "10:00", status: "Due Today" },
  { id: 2, type: "Membership Renewal", notes: "Platinum", customer: "Raj Malhotra", date: "2026-12-16", time: "10:00", status: "Upcoming" },
  { id: 3, type: "Package Expiry", notes: "Facial – 2 Sessions Left", customer: "Anjali Singh", date: "2026-12-18", time: "10:00", status: "Upcoming" },
  { id: 4, type: "Re-engagement", notes: "No Visit in 60 Days", customer: "Vikas Jain", date: "2026-12-19", time: "10:00", status: "Upcoming" },
  { id: 5, type: "Appointment Reminder", notes: "Tomorrow 4:00 PM", customer: "Riya Verma", date: "2026-12-16", time: "16:00", status: "Due Today" },
];

const AUTOMATION_DEFS: Array<{ label: string; icon: LucideIcon }> = [
  { label: "Birthday Wishes", icon: Gift },
  { label: "Membership Renewal", icon: Crown },
  { label: "Package Expiry", icon: Layers },
  { label: "No-Show Follow-up", icon: Calendar },
  { label: "Inactivity (No Visit)", icon: Users },
];

const TEMPLATES: Array<[string, string]> = [
  ["Birthday Wish + Offer", "Happy birthday, {customer}! Enjoy a special birthday offer on your next visit to Elite Unisex Salon."],
  ["Post Service Follow-up", "Hi {customer}, we hope you loved your recent salon service. Let us know if you have any feedback."],
  ["Membership Renewal", "Hi {customer}, your SalonDesk membership is due for renewal. Visit us to keep enjoying your benefits."],
  ["Package Reminder", "Hi {customer}, remember to use your remaining package sessions before expiry."],
  ["Appointment Reminder", "Hi {customer}, this is a reminder for your upcoming salon appointment."],
  ["Re-engagement", "Hi {customer}, we miss you at Elite Unisex Salon! Book your next visit whenever you're ready."],
];

function defaultState(): BirthdayState {
  return {
    reminders: INITIAL_REMINDERS.map((r) => ({ ...r })),
    automations: AUTOMATION_DEFS.map(() => true),
    drafts: [],
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function statusFor(date: string): ReminderStatus {
  if (date === BASE_DATE) return "Due Today";
  return date < BASE_DATE ? "Overdue" : "Upcoming";
}

function dateLabel(date: string): string {
  return new Date(date + "T12:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function statusBadgeClass(status: ReminderStatus): string {
  if (status === "Due Today") return "today";
  if (status === "Upcoming") return "upcoming";
  if (status === "Overdue") return "overdue";
  return "completed";
}

function iconFor(type: string): LucideIcon {
  const map: Record<string, LucideIcon> = {
    "Post Service Follow-up": Phone,
    "Birthday Wish": Gift,
    "Membership Renewal": Star,
    "Package Expiry": Layers,
    "No-show Follow-up": Calendar,
    "Re-engagement": RefreshCw,
    "Appointment Reminder": Calendar,
  };
  return map[type] ?? Bell;
}

function isReminder(value: unknown): value is Reminder {
  if (!value || typeof value !== "object") return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.id === "number" &&
    typeof r.type === "string" &&
    typeof r.customer === "string" &&
    typeof r.date === "string" &&
    typeof r.time === "string" &&
    ["Due Today", "Upcoming", "Overdue", "Completed"].includes(String(r.status))
  );
}

// ---------------------------------------------------------------------------
// Editor dialog
// ---------------------------------------------------------------------------

function EditorDialog({ spec, onClose }: { spec: EditorSpec; onClose: () => void }) {
  const groups = useMemo(() => {
    const result: Array<{ grid: boolean; fields: DialogField[] }> = [];
    for (const field of spec.fields) {
      const last = result[result.length - 1];
      if (last && last.grid === Boolean(field.grid)) last.fields.push(field);
      else result.push({ grid: Boolean(field.grid), fields: [field] });
    }
    return result;
  }, [spec.fields]);

  return (
    <div className="dialog-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="editor-title">
        <button type="button" className="dialog-close" aria-label="Close" onClick={onClose}><X aria-hidden="true" /></button>
        <h2 id="editor-title">{spec.title}</h2>
        <p className="dialog-text">{spec.intro}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const values: Record<string, string> = {};
            for (const field of spec.fields) values[field.name] = String(data.get(field.name) ?? "");
            spec.onSave(values);
          }}
        >
          {groups.map((group) =>
            group.grid ? (
              <div className="form-grid" key={group.fields[0].name}>
                {group.fields.map((f) => (
                  <label key={f.name}>
                    {f.label}
                    <input name={f.name} type={f.type ?? "text"} defaultValue={f.value} required={f.required} />
                  </label>
                ))}
              </div>
            ) : (
              group.fields.map((f) => (
                <label key={f.name}>
                  {f.label}
                  {f.type === "textarea" ? (
                    <textarea name={f.name} rows={4} defaultValue={f.value} placeholder={f.placeholder} required={f.required} />
                  ) : f.type === "select" ? (
                    <select name={f.name} defaultValue={f.value} required={f.required}>
                      {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input name={f.name} type={f.type ?? "text"} defaultValue={f.value} placeholder={f.placeholder} required={f.required} />
                  )}
                </label>
              ))
            )
          )}
          {spec.actions && (
            <div className="editor-actions">
              {spec.actions.map((a) => (
                <button key={a.label} type="button" disabled={a.disabled} onClick={a.run}>{a.label}</button>
              ))}
            </div>
          )}
          <div className="form-actions">
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="primary">{spec.saveLabel}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function BirthdayRemindersPage() {
  const [state, setState] = useState<BirthdayState>(defaultState);
  const [selectedTab, setSelectedTab] = useState("All");
  const [birthChecks, setBirthChecks] = useState<Set<number>>(new Set());
  const [reminderChecks, setReminderChecks] = useState<Set<number>>(new Set());
  const [form, setForm] = useState({ type: "Follow-up", customer: "", date: BASE_DATE, time: "10:00", notes: "" });
  const [editor, setEditor] = useState<EditorSpec | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(new Date("2026-12-01T12:00:00"));
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [info, setInfo] = useState<{ title: string; text: string } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; items: RowMenuItem[] } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const customerRef = useRef<HTMLInputElement>(null);

  function persist(next: BirthdayState) {
    setState(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (!stored || !active) return;
        const parsed = JSON.parse(stored) as BirthdayState | null;
        if (
          parsed &&
          Array.isArray(parsed.reminders) &&
          parsed.reminders.every(isReminder) &&
          Array.isArray(parsed.automations) &&
          parsed.automations.length === AUTOMATION_DEFS.length &&
          parsed.automations.every((v) => typeof v === "boolean") &&
          Array.isArray(parsed.drafts)
        ) {
          setState(parsed);
        }
      } catch { /* fall back to defaults */ }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!menu && !editor && !calendarOpen && !templatesOpen && !info) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (menu) setMenu(null);
      else if (editor) setEditor(null);
      else if (calendarOpen) setCalendarOpen(false);
      else if (templatesOpen) setTemplatesOpen(false);
      else setInfo(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menu, editor, calendarOpen, templatesOpen, info]);

  const reminders = state.reminders.filter((r) =>
    selectedTab === "All" ? r.status !== "Completed" : r.status === selectedTab
  );

  const customerNames = useMemo(
    () => [...new Set([...BIRTHDAYS.map((b) => b.name), ...state.reminders.map((r) => r.customer)])],
    [state.reminders]
  );

  const calendarCells = useMemo(() => {
    const y = calendarMonth.getFullYear();
    const m = calendarMonth.getMonth();
    const offset = new Date(y, m, 1).getDay();
    const days = new Date(y, m + 1, 0).getDate();
    const cells: Array<{ key: string; day: number | null; names: string[] }> = [];
    for (let i = 0; i < offset; i++) cells.push({ key: `empty-${i}`, day: null, names: [] });
    for (let d = 1; d <= days; d++) {
      const iso = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ key: `day-${d}`, day: d, names: BIRTHDAYS.filter((b) => b.date === iso).map((b) => b.name) });
    }
    return cells;
  }, [calendarMonth]);

  function totalStatus(status: string): number {
    const matches = (list: Reminder[]) =>
      list.filter((r) => (status === "All" ? r.status !== "Completed" : r.status === status)).length;
    return Math.max(0, (STATUS_BASELINE[status] ?? 0) + matches(state.reminders) - matches(INITIAL_REMINDERS));
  }

  function dueThisWeek(): number {
    const inWeek = (list: Reminder[]) =>
      list.filter((r) => {
        const days = (new Date(r.date + "T12:00:00").getTime() - new Date(BASE_DATE + "T12:00:00").getTime()) / 86400000;
        return r.status !== "Completed" && days >= 0 && days <= 6;
      }).length;
    return Math.max(0, WEEK_BASELINE + inWeek(state.reminders) - inWeek(INITIAL_REMINDERS));
  }

  function nextReminderId(): number {
    return Math.max(0, ...state.reminders.map((r) => r.id)) + 1;
  }

  function nextDraftId(): number {
    return Math.max(0, ...state.drafts.map((d) => d.id)) + 1;
  }

  function addDraft(kind: string, customer: string, message: string) {
    persist({
      ...state,
      drafts: [...state.drafts, { id: nextDraftId(), kind, customer, message, date: BASE_DATE }],
    });
  }

  function updateReminder(id: number, patch: Partial<Reminder>) {
    persist({
      ...state,
      reminders: state.reminders.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  }

  function deleteReminder(id: number) {
    persist({ ...state, reminders: state.reminders.filter((r) => r.id !== id) });
  }

  function messageDraft(person: BirthdayCustomer | null, mode = "Birthday Wish", templateIndex = 0) {
    const who = person?.name ?? "";
    const body = TEMPLATES[templateIndex][1];
    setEditor({
      title: mode,
      intro: person
        ? `Customer: ${who} · ${person.phone}`
        : "Choose a customer and personalize the message. No message is sent by this demo.",
      saveLabel: "Save Draft",
      fields: [
        { label: "Customer", name: "customer", value: who, required: true },
        { label: "Message", name: "message", value: body.replaceAll("{customer}", who || "{customer}"), type: "textarea" },
      ],
      onSave: (values) => {
        addDraft(mode, values.customer, values.message);
        setEditor(null);
        showToast("Saved in this browser.");
      },
    });
  }

  function campaignDraft() {
    const count = birthChecks.size || BIRTHDAYS.length;
    setEditor({
      title: "Create Birthday Campaign",
      intro: `Create a local draft for ${count} available birthday customers. Campaign delivery requires integration with a messaging service.`,
      saveLabel: "Save Draft",
      fields: [
        { label: "Campaign name", name: "name", value: "Birthday Special", required: true },
        { label: "Offer", name: "offer", value: "10% off on your next visit" },
        { label: "Message", name: "message", value: TEMPLATES[0][1], type: "textarea" },
        { label: "Schedule date", name: "date", value: BASE_DATE, type: "date", required: true },
      ],
      onSave: (values) => {
        const customers = birthChecks.size
          ? BIRTHDAYS.filter((b) => birthChecks.has(b.id)).map((b) => b.name)
          : BIRTHDAYS.map((b) => b.name);
        addDraft("Birthday Campaign", customers.join(", "), `${values.name}: ${values.offer} — ${values.message}`);
        setEditor(null);
        showToast("Saved in this browser.");
      },
    });
  }

  function editReminder(reminder: Reminder) {
    setEditor({
      title: "Edit Reminder",
      intro: `${reminder.customer} · ${reminder.status}`,
      saveLabel: "Save Changes",
      fields: [
        { label: "Task", name: "type", value: reminder.type, required: true },
        { label: "Customer", name: "customer", value: reminder.customer, required: true },
        { label: "Due date", name: "date", value: reminder.date, type: "date", required: true, grid: true },
        { label: "Due time", name: "time", value: reminder.time, type: "time", required: true, grid: true },
        { label: "Notes", name: "notes", value: reminder.notes, type: "textarea" },
        {
          label: "Status",
          name: "status",
          value: reminder.status,
          type: "select",
          options: ["Due Today", "Upcoming", "Overdue", "Completed"],
        },
      ],
      actions: [
        {
          label: "Mark Completed",
          disabled: reminder.status === "Completed",
          run: () => {
            updateReminder(reminder.id, { status: "Completed" });
            setReminderChecks((prev) => { const next = new Set(prev); next.delete(reminder.id); return next; });
            setEditor(null);
            showToast("Reminder marked completed.");
          },
        },
        {
          label: "Delete Reminder",
          run: () => {
            deleteReminder(reminder.id);
            setReminderChecks((prev) => { const next = new Set(prev); next.delete(reminder.id); return next; });
            setEditor(null);
            showToast("Reminder deleted.");
          },
        },
      ],
      onSave: (values) => {
        updateReminder(reminder.id, {
          type: values.type,
          customer: values.customer,
          date: values.date,
          time: values.time,
          notes: values.notes,
          status: values.status as ReminderStatus,
        });
        setEditor(null);
        showToast("Saved in this browser.");
      },
    });
  }

  function openRowMenu(event: React.MouseEvent<HTMLButtonElement>, person: BirthdayCustomer) {
    const rect = event.currentTarget.getBoundingClientRect();
    setMenu({
      x: rect.left,
      y: rect.bottom,
      items: [
        { label: "Create wish draft", icon: Gift, run: () => messageDraft(person) },
        {
          label: "Create reminder",
          icon: Bell,
          run: () => {
            setForm({ type: "Birthday Wish", customer: person.name, date: person.date, time: "10:00", notes: "" });
            customerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            customerRef.current?.focus();
          },
        },
        {
          label: "View customer",
          icon: Users,
          run: () => setInfo({ title: person.name, text: `${person.phone} · Birthday ${dateLabel(person.date)} · Turns ${person.age}` }),
        },
      ],
    });
  }

  function handleCreateReminder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.customer.trim()) { showToast("Customer name is required."); return; }
    const type = form.type === "Follow-up" ? "Post Service Follow-up" : form.type;
    persist({
      ...state,
      reminders: [
        {
          id: nextReminderId(),
          type,
          notes: form.notes,
          customer: form.customer.trim(),
          date: form.date,
          time: form.time,
          status: statusFor(form.date),
        },
        ...state.reminders,
      ],
    });
    setSelectedTab("All");
    setForm({ type: "Follow-up", customer: "", date: BASE_DATE, time: "10:00", notes: "" });
    showToast("Reminder created in this browser.");
  }

  function focusCreatePanel() {
    customerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    customerRef.current?.focus();
  }

  return (
    <div className="birthday-reminders-page">
      <section className="page-head">
        <div>
          <h1>Birthday & Reminders</h1>
          <p>Never miss a special day or important follow-up. Manage birthdays, customer reminders and automated alerts.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="primary" onClick={focusCreatePanel}>
            <Plus aria-hidden="true" /> Create Reminder
          </button>
        </div>
      </section>

      <CustomersSubNav />

      <div className="birthday-workspace">
        <div className="birthday-left">
          {/* Metrics */}
          <section className="metrics-panel">
            <div className="birthday-metrics">
              <div className="metric birthday">
                <span className="metric-icon"><Gift className="icon" aria-hidden="true" /></span>
                <div><strong>12</strong><p>Birthdays<br />(Next 30 Days)</p></div>
              </div>
              <div className="metric">
                <span className="metric-icon"><Bell className="icon" aria-hidden="true" /></span>
                <div><strong>{totalStatus("All")}</strong><p>Active Reminders</p></div>
              </div>
              <div className="metric">
                <span className="metric-icon"><Check className="icon" aria-hidden="true" /></span>
                <div><strong>{dueThisWeek()}</strong><p>Due This Week</p></div>
              </div>
              <div className="metric overdue">
                <span className="metric-icon"><Clock className="icon" aria-hidden="true" /></span>
                <div><strong>{totalStatus("Overdue")}</strong><p>Overdue</p></div>
              </div>
              <div className="metric ontime">
                <span className="metric-icon"><CalendarCheck className="icon" aria-hidden="true" /></span>
                <div><strong>94%</strong><p>On-time Completion</p></div>
              </div>
            </div>
          </section>

          {/* Birthdays + reminders */}
          <div className="left-grid">
            <section className="panel birthday-panel">
              <div className="section-head">
                <h2 className="section-title"><Gift className="icon" aria-hidden="true" /> Upcoming Birthdays <small>(Next 30 Days)</small></h2>
                <button type="button" className="outline-sm" onClick={() => setCalendarOpen(true)}>
                  <Calendar className="icon" aria-hidden="true" /> View Calendar
                </button>
              </div>
              {birthChecks.size > 0 && (
                <div className="bulk">
                  <b>{birthChecks.size} selected</b>
                  <button type="button" onClick={campaignDraft}>Create wish drafts</button>
                  <button type="button" onClick={() => setBirthChecks(new Set())}>Clear selection</button>
                </div>
              )}
              <div className="table-scroll">
                <table className="birthday-table">
                  <colgroup>{[9, 36, 23, 11, 21].map((w) => <col key={w} style={{ width: `${w}%` }} />)}</colgroup>
                  <thead>
                    <tr>
                      <th className="center">
                        <input
                          className="check"
                          type="checkbox"
                          checked={BIRTHDAYS.length > 0 && birthChecks.size === BIRTHDAYS.length}
                          onChange={(e) => setBirthChecks(e.target.checked ? new Set(BIRTHDAYS.map((b) => b.id)) : new Set())}
                          aria-label="Select all birthdays"
                        />
                      </th>
                      <th>Customer</th>
                      <th>Birthday</th>
                      <th className="center">Turns</th>
                      <th className="center">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {BIRTHDAYS.map((b) => (
                      <tr key={b.id}>
                        <td className="center">
                          <input
                            className="check"
                            type="checkbox"
                            checked={birthChecks.has(b.id)}
                            onChange={(e) => setBirthChecks((prev) => { const next = new Set(prev); e.target.checked ? next.add(b.id) : next.delete(b.id); return next; })}
                            aria-label={`Select ${b.name}`}
                          />
                        </td>
                        <td>
                          <div className="birthday-person">
                            <img src={b.photo} alt="" />
                            <div><strong>{b.name}</strong><small>{b.phone}</small></div>
                          </div>
                        </td>
                        <td className="birthday-date">{dateLabel(b.date)}</td>
                        <td className="center">{b.age}</td>
                        <td>
                          <div className="birthday-actions">
                            <button type="button" aria-label={`Birthday wish for ${b.name}`} onClick={() => messageDraft(b)}><Gift className="icon" aria-hidden="true" /></button>
                            <button type="button" className="whatsapp" aria-label={`WhatsApp draft for ${b.name}`} onClick={() => messageDraft(b, "WhatsApp Birthday Draft")}><MessageCircle className="icon" aria-hidden="true" /></button>
                            <button type="button" aria-label={`More actions for ${b.name}`} onClick={(e) => openRowMenu(e, b)}><MoreHorizontal className="icon" aria-hidden="true" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="panel reminder-panel">
              <div className="section-head">
                <h2 className="section-title"><Clock className="icon" aria-hidden="true" /> Reminders & Follow-ups</h2>
              </div>
              <div className="reminder-tabs">
                {TABS.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className={selectedTab === tab ? "active" : ""}
                    aria-pressed={selectedTab === tab}
                    onClick={() => setSelectedTab(tab)}
                  >
                    {tab} ({totalStatus(tab)})
                  </button>
                ))}
              </div>
              {reminderChecks.size > 0 && (
                <div className="bulk">
                  <b>{reminderChecks.size} selected</b>
                  <button
                    type="button"
                    onClick={() => {
                      const ids = new Set(reminderChecks);
                      persist({
                        ...state,
                        reminders: state.reminders.map((r) => (ids.has(r.id) ? { ...r, status: "Completed" } : r)),
                      });
                      setReminderChecks(new Set());
                      showToast("Reminders marked completed.");
                    }}
                  >
                    Mark completed
                  </button>
                  <button type="button" onClick={() => setReminderChecks(new Set())}>Clear selection</button>
                </div>
              )}
              <div className="table-scroll">
                <table className="reminder-table">
                  <colgroup>{[7, 40, 19, 17, 17].map((w, i) => <col key={`col-${i}`} style={{ width: `${w}%` }} />)}</colgroup>
                  <thead>
                    <tr>
                      <th className="center">
                        <input
                          className="check"
                          type="checkbox"
                          checked={reminders.length > 0 && reminderChecks.size === reminders.length}
                          onChange={(e) => setReminderChecks(e.target.checked ? new Set(reminders.map((r) => r.id)) : new Set())}
                          aria-label="Select all reminders"
                        />
                      </th>
                      <th>Reminder / Task</th>
                      <th>Customer</th>
                      <th>Due Date</th>
                      <th className="center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reminders.map((r) => {
                      const Icon = iconFor(r.type);
                      return (
                        <tr
                          key={r.id}
                          tabIndex={0}
                          onClick={(e) => { if (!(e.target as HTMLElement).closest("input")) editReminder(r); }}
                          onKeyDown={(e) => { if (e.key === "Enter") editReminder(r); }}
                        >
                          <td className="center">
                            <input
                              className="check"
                              type="checkbox"
                              checked={reminderChecks.has(r.id)}
                              onChange={(e) => setReminderChecks((prev) => { const next = new Set(prev); e.target.checked ? next.add(r.id) : next.delete(r.id); return next; })}
                              aria-label={`Select ${r.type} for ${r.customer}`}
                            />
                          </td>
                          <td>
                            <div className="task-person">
                              <Icon className="icon" aria-hidden="true" />
                              <div><strong>{r.type}</strong>{r.notes && <small>({r.notes})</small>}</div>
                            </div>
                          </td>
                          <td>{r.customer}</td>
                          <td className="due-date">{dateLabel(r.date)}</td>
                          <td className="center"><span className={`status-badge ${statusBadgeClass(r.status)}`}>{r.status}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {reminders.length === 0 && <div className="empty-message">No matching reminder records are included in the local preview.</div>}
              </div>
            </section>
          </div>

          {/* Campaign + templates */}
          <div className="left-grid">
            <section className="panel campaign-panel">
              <div className="section-head">
                <h2 className="section-title"><Megaphone className="icon" aria-hidden="true" /> Birthday Campaign</h2>
              </div>
              <div className="campaign-banner">
                <img src="/birthday/giftart.png" alt="Purple and gold wrapped gift" />
                <div className="campaign-copy">
                  <h3>Make Their Birthday Special!</h3>
                  <p>Send personalized wishes with exclusive<br />offers and reward points.</p>
                  <button type="button" className="primary" onClick={campaignDraft}>Create Birthday Campaign</button>
                </div>
              </div>
            </section>

            <section className="panel templates-panel">
              <div className="section-head">
                <h2 className="section-title"><Mail className="icon" aria-hidden="true" /> Quick Templates</h2>
                <button type="button" className="text-button" onClick={() => setTemplatesOpen(true)}>View All</button>
              </div>
              <div className="templates-grid">
                {TEMPLATES.slice(0, 4).map(([title], index) => (
                  <button key={title} type="button" className="template" onClick={() => messageDraft(null, title, index)}>
                    <Mail className="icon" aria-hidden="true" /> <span>{title}</span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>

        {/* Right column */}
        <aside className="birthday-right">
          <section className="panel create-panel">
            <h2 className="section-title"><Bell className="icon" aria-hidden="true" /> Create New Reminder</h2>
            <form className="reminder-form" onSubmit={handleCreateReminder}>
              <label>Reminder Type <span className="req">*</span>
                <select name="type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} required>
                  {REMINDER_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label>Customer <span className="req">*</span>
                <span className="customer-input">
                  <Search className="icon" aria-hidden="true" />
                  <input
                    ref={customerRef}
                    name="customer"
                    type="text"
                    list="customerList"
                    placeholder="Search customer..."
                    value={form.customer}
                    onChange={(e) => setForm({ ...form, customer: e.target.value })}
                    required
                  />
                </span>
              </label>
              <datalist id="customerList">
                {customerNames.map((n) => <option key={n} value={n} />)}
              </datalist>
              <label>Due Date & Time <span className="req">*</span>
                <span className="due-inputs">
                  <input name="date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} aria-label="Due date" required />
                  <input name="time" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} aria-label="Due time" required />
                </span>
              </label>
              <label>Notes
                <textarea name="notes" placeholder="Add reminder details..." value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </label>
              <button type="submit" className="primary">Create Reminder</button>
            </form>
          </section>

          <section className="panel automation-panel">
            <h2 className="section-title"><Settings className="icon" aria-hidden="true" /> Automated Reminders</h2>
            <div className="automation-list">
              {AUTOMATION_DEFS.map((def, index) => {
                const Icon = def.icon;
                const on = state.automations[index];
                return (
                  <div className="automation-row" key={def.label}>
                    <span style={def.icon === Crown ? { color: "#e88900" } : undefined}><Icon className="icon" aria-hidden="true" /></span>
                    <strong>{def.label}</strong>
                    <button
                      type="button"
                      className={`switch ${on ? "on" : ""}`}
                      role="switch"
                      aria-checked={on}
                      aria-label={def.label}
                      onClick={() => persist({ ...state, automations: state.automations.map((v, i) => (i === index ? !v : v)) })}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>

      {/* Editor dialog */}
      {editor && <EditorDialog spec={editor} onClose={() => setEditor(null)} />}

      {/* Calendar dialog */}
      {calendarOpen && (
        <div className="dialog-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setCalendarOpen(false); }}>
          <div className="dialog wide-dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-title">
            <button type="button" className="dialog-close" aria-label="Close" onClick={() => setCalendarOpen(false)}><X aria-hidden="true" /></button>
            <h2 id="calendar-title">Birthday Calendar</h2>
            <div className="calendar-nav">
              <button type="button" aria-label="Previous month" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}><ChevronLeft aria-hidden="true" /></button>
              <strong>{calendarMonth.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</strong>
              <button type="button" aria-label="Next month" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}><ChevronRight aria-hidden="true" /></button>
            </div>
            <div className="calendar-grid">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div className="calendar-label" key={d}>{d}</div>)}
              {calendarCells.map((cell) => (
                <div className={`calendar-day ${cell.day === null ? "empty" : ""} ${cell.names.length ? "has-birthday" : ""}`} key={cell.key}>
                  {cell.day}
                  {cell.names.map((n) => <small key={n}>{n}</small>)}
                </div>
              ))}
            </div>
            <p className="dialog-text" style={{ marginTop: "0.75em" }}>Calendar contains the birthday records supplied in this reference.</p>
          </div>
        </div>
      )}

      {/* Templates dialog */}
      {templatesOpen && (
        <div className="dialog-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setTemplatesOpen(false); }}>
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="templates-title">
            <button type="button" className="dialog-close" aria-label="Close" onClick={() => setTemplatesOpen(false)}><X aria-hidden="true" /></button>
            <h2 id="templates-title">Message Templates</h2>
            <p className="dialog-text">Choose a template to customize and save a local message draft.</p>
            <div className="template-list">
              {TEMPLATES.map(([title], index) => (
                <button
                  key={title}
                  type="button"
                  onClick={() => { setTemplatesOpen(false); messageDraft(null, title, index); }}
                >
                  <Mail className="icon" aria-hidden="true" /> {title}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Info dialog */}
      {info && (
        <div className="dialog-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setInfo(null); }}>
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="info-title">
            <button type="button" className="dialog-close" aria-label="Close" onClick={() => setInfo(null)}><X aria-hidden="true" /></button>
            <h2 id="info-title">{info.title}</h2>
            <p>{info.text}</p>
            <div className="form-actions">
              <button type="button" className="primary" onClick={() => setInfo(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Row menu */}
      {menu && (
        <>
          <div className="row-menu-backdrop" onClick={() => setMenu(null)} />
          <div className="row-menu" role="menu" style={{ left: menu.x, top: menu.y }}>
            {menu.items.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={() => { setMenu(null); item.run(); }}
              >
                <item.icon className="icon" aria-hidden="true" /> {item.label}
              </button>
            ))}
          </div>
        </>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

export default BirthdayRemindersPage;