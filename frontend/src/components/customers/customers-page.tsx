"use client";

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
  Download,
  Eye,
  Filter,
  Heart,
  IndianRupee,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  Search,
  Shield,
  SlidersHorizontal,
  Star,
  Tag,
  Users,
  X,
} from "lucide-react";
import "../../styles/customers.css";

// ---------------------------------------------------------------------------
// Types & sample data
// ---------------------------------------------------------------------------

type CustomerStatus = "Active" | "Inactive" | "VIP" | "New";
type Gender = "Male" | "Female" | "Other";
type Source = "Walk-in" | "Referral" | "Online" | "Social Media" | "Other";
type SortField = "name" | "phone" | "email" | "totalVisits" | "totalSpend" | "lastVisit" | "createdAt";

interface Customer {
  id: number;
  name: string;
  phone: string;
  email: string;
  avatar?: string;
  gender: Gender;
  dateOfBirth: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  status: CustomerStatus;
  tags: string[];
  totalVisits: number;
  totalSpend: number;
  loyaltyPoints: number;
  lastVisit: string;
  preferredStaff?: string;
  preferredService?: string;
  notes: string;
  createdAt: string;
  source: Source;
  marketingConsent: boolean;
}

type EditorMode = "New Customer" | "Edit Customer";

interface EditorState {
  mode: EditorMode;
  id: number | null;
  name: string;
  phone: string;
  email: string;
  gender: Gender;
  dateOfBirth: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  status: CustomerStatus;
  tags: string[];
  totalVisits: number;
  totalSpend: number;
  loyaltyPoints: number;
  lastVisit: string;
  preferredStaff?: string;
  preferredService?: string;
  source: Source;
  marketingConsent: boolean;
  notes: string;
}

const BASE_DATE = "2026-12-15";
const STORAGE_KEY = "salondesk-customers-v1";
const ROWS_OPTIONS = [10, 25, 50, 100];

const STAFF_OPTIONS = ["Aman", "Neha", "Raj", "Pooja", "Any"];
const STATUS_OPTIONS: CustomerStatus[] = ["Active", "Inactive", "VIP", "New"];
const GENDER_OPTIONS: Gender[] = ["Male", "Female", "Other"];
const SOURCE_OPTIONS: Source[] = ["Walk-in", "Referral", "Online", "Social Media", "Other"];
const SORT_OPTIONS: { value: SortField; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "phone", label: "Phone" },
  { value: "email", label: "Email" },
  { value: "totalVisits", label: "Total Visits" },
  { value: "totalSpend", label: "Total Spend" },
  { value: "lastVisit", label: "Last Visit" },
  { value: "createdAt", label: "Date Added" },
];

const CUSTOMER_AVATARS: Record<string, string> = {
  "Rohit Verma": "/dashboard/dashboard-3.png",
  "Priya Sharma": "/dashboard/dashboard-4.png",
  "Vikas Jain": "/dashboard/dashboard-5.png",
  "Sneha Gupta": "/dashboard/dashboard-6.png",
  "Karan Mehta": "/dashboard/dashboard-7.png",
  "Megha Desai": "/appointments/megha-desai.png",
};

const INITIAL_CUSTOMERS_DATA: Array<[
  string, string, string, Gender, string, string, string, string, string,
  CustomerStatus, string[], number, number, number, string, string, string,
  string, string, string, boolean
]> = [
  ["Rohit Verma", "+91 98765 43210", "rohit.verma@email.com", "Male", "1990-05-15", "123 MG Road", "Pune", "Maharashtra", "411001", "Active", ["Regular", "Hair"], 24, 45800, 2400, "2026-12-10", "Aman", "Haircut + Beard", "Walk-in", "Prefers morning appointments", "2025-01-15", true],
  ["Priya Sharma", "+91 91234 56780", "priya.sharma@email.com", "Female", "1988-08-22", "45 FC Road", "Pune", "Maharashtra", "411005", "VIP", ["Colour", "VIP"], 38, 124500, 5200, "2026-12-12", "Neha", "Hair Colour", "Referral", "Ammonia-free colour only", "2024-11-20", true],
  ["Vikas Jain", "+91 99887 66554", "vikas.jain@email.com", "Male", "1992-11-03", "789 JM Road", "Pune", "Maharashtra", "411004", "Active", ["Styling"], 15, 18900, 950, "2026-12-08", "Raj", "Haircut", "Online", "Likes fade cuts", "2025-03-10", false],
  ["Sneha Gupta", "+91 98765 11223", "sneha.gupta@email.com", "Female", "1995-03-18", "321 Camp Road", "Pune", "Maharashtra", "411001", "Active", ["Facial", "Skincare"], 12, 22800, 1200, "2026-12-11", "Pooja", "Facial", "Walk-in", "Sensitive skin", "2025-06-22", true],
  ["Karan Mehta", "+91 90123 44556", "karan.mehta@email.com", "Male", "1985-07-25", "555 SB Road", "Pune", "Maharashtra", "411016", "Active", ["Beard"], 8, 8900, 400, "2026-12-05", "Raj", "Beard Trim", "Referral", "", "2025-09-01", false],
  ["Megha Desai", "+91 98765 43210", "megha.desai@email.com", "Female", "1993-12-10", "222 Koregaon Park", "Pune", "Maharashtra", "411001", "VIP", ["Colour", "Treatment", "VIP"], 42, 212400, 8500, "2026-12-14", "Neha", "Hair Colour + Treatment", "Referral", "Ammonia-free, VIP client", "2024-08-15", true],
  ["Aditya Roy", "+91 99887 66543", "aditya.roy@email.com", "Male", "1991-04-30", "777 Aundh Road", "Pune", "Maharashtra", "411007", "New", ["Haircut"], 3, 897, 50, "2026-12-01", "Aman", "Haircut", "Walk-in", "First visit", "2026-11-28", true],
  ["Ritika Malhotra", "+91 91234 55667", "ritika.malhotra@email.com", "Female", "1989-09-12", "888 Viman Nagar", "Pune", "Maharashtra", "411014", "Active", ["Facial", "Cleanup"], 18, 34200, 1800, "2026-11-28", "Pooja", "Facial + Cleanup", "Online", "Monthly facial", "2025-04-12", true],
  ["Ankit Singh", "+91 99876 55432", "ankit.singh@email.com", "Male", "1994-02-14", "999 Baner Road", "Pune", "Maharashtra", "411045", "Active", ["Styling", "Hair Spa"], 22, 28600, 1450, "2026-11-20", "Aman", "Haircut + Styling", "Social Media", "Hair spa quarterly", "2025-07-05", false],
  ["Simran Kaur", "+91 98765 33445", "simran.kaur@email.com", "Female", "1987-11-08", "111 Kalyani Nagar", "Pune", "Maharashtra", "411006", "Active", ["Highlights"], 28, 56800, 2900, "2026-11-15", "Neha", "Highlights", "Referral", "Touch up every 8 weeks", "2025-02-20", true],
];

const KNOWN_CUSTOMER_ID = 2; // Priya Sharma
const KNOWN_CUSTOMER = {
  visits: "38",
  spend: "₹1,24,500",
  lastVisit: "12 Dec 2026",
  points: "5,200",
};

const INITIAL_CUSTOMERS: Customer[] = INITIAL_CUSTOMERS_DATA.map((row, index) => {
  const [
    name, phone, email, gender, dateOfBirth, address, city, state, pincode,
    status, tags, totalVisits, totalSpend, loyaltyPoints, lastVisit,
    preferredStaff, preferredService, source, notes, createdAt, marketingConsent
  ] = row;
  return {
    id: index + 1,
    name,
    phone,
    email,
    avatar: CUSTOMER_AVATARS[name],
    gender,
    dateOfBirth,
    address,
    city,
    state,
    pincode,
    status,
    tags,
    totalVisits,
    totalSpend,
    loyaltyPoints,
    lastVisit,
    preferredStaff,
    preferredService,
    source: source as Source,
    notes,
    createdAt,
    marketingConsent,
  };
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

function formatCurrency(amount: number): string {
  return "₹" + amount.toLocaleString("en-IN");
}

function formatPhone(phone: string): string {
  return phone;
}

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("");
}

function ageFromDob(dob: string): number {
  const today = new Date();
  const birth = new Date(dob);
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_CUSTOMERS);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [genderFilter, setGenderFilter] = useState("All Gender");
  const [cityFilter, setCityFilter] = useState("All Cities");
  const [sourceFilter, setSourceFilter] = useState("All Sources");
  const [selected, setSelected] = useState<number | null>(KNOWN_CUSTOMER_ID);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortAsc, setSortAsc] = useState(true);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [info, setInfo] = useState<{ title: string; text: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<number | null>(null);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const detailRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored && active) setCustomers(JSON.parse(stored) as Customer[]);
      } catch {
        // fall back to sample data
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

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

  function persist(next: Customer[]) {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { }
  }

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const allCities = useMemo(() => [...new Set(customers.map(c => c.city))].sort(), [customers]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const list = customers.filter(c =>
      (statusFilter === "All Status" || c.status === statusFilter) &&
      (genderFilter === "All Gender" || c.gender === genderFilter) &&
      (cityFilter === "All Cities" || c.city === cityFilter) &&
      (sourceFilter === "All Sources" || c.source === sourceFilter) &&
      (!q || [c.name, c.phone, c.email, c.city, ...c.tags].join(" ").toLowerCase().includes(q))
    );
    return [...list].sort((a, b) => {
      let av: string | number = a[sortField];
      let bv: string | number = b[sortField];
      if (typeof av === "string") av = av.toLowerCase();
      if (typeof bv === "string") bv = bv.toLowerCase();
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [customers, query, statusFilter, genderFilter, cityFilter, sourceFilter, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const pagedCustomers = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const selectedCustomer = useMemo(() => customers.find(c => c.id === selected) ?? null, [customers, selected]);

  function selectCustomer(id: number) {
    setSelected(id);
    setMenuFor(null);
    if (window.innerWidth < 920) {
      detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function openEditor(mode: EditorMode, customer: Customer | null = null) {
    setEditor({
      mode,
      id: customer?.id ?? null,
      name: customer?.name ?? "",
      phone: customer?.phone ?? "",
      email: customer?.email ?? "",
      gender: customer?.gender ?? "Male",
      dateOfBirth: customer?.dateOfBirth ?? "",
      address: customer?.address ?? "",
      city: customer?.city ?? "",
      state: customer?.state ?? "Maharashtra",
      pincode: customer?.pincode ?? "",
      status: customer?.status ?? "New",
      tags: customer?.tags ?? [],
      totalVisits: customer?.totalVisits ?? 0,
      totalSpend: customer?.totalSpend ?? 0,
      loyaltyPoints: customer?.loyaltyPoints ?? 0,
      lastVisit: customer?.lastVisit ?? "",
      preferredStaff: customer?.preferredStaff ?? "",
      preferredService: customer?.preferredService ?? "",
      source: customer?.source ?? "Walk-in",
      marketingConsent: customer?.marketingConsent ?? true,
      notes: customer?.notes ?? "",
    });
    setMenuFor(null);
  }

  function saveEditor(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const form = new FormData(event.currentTarget);
    const entry: Customer = {
      id: editor.id ?? Math.max(0, ...customers.map(c => c.id)) + 1,
      name: String(form.get("name") ?? ""),
      phone: String(form.get("phone") ?? ""),
      email: String(form.get("email") ?? ""),
      gender: String(form.get("gender") ?? "Male") as Gender,
      dateOfBirth: String(form.get("dateOfBirth") ?? ""),
      address: String(form.get("address") ?? ""),
      city: String(form.get("city") ?? ""),
      state: String(form.get("state") ?? "Maharashtra"),
      pincode: String(form.get("pincode") ?? ""),
      status: String(form.get("status") ?? "New") as CustomerStatus,
      tags: String(form.get("tags") ?? "").split(",").map(t => t.trim()).filter(Boolean),
      totalVisits: Number(form.get("totalVisits") ?? 0),
      totalSpend: Number(form.get("totalSpend") ?? 0),
      loyaltyPoints: Number(form.get("loyaltyPoints") ?? 0),
      lastVisit: String(form.get("lastVisit") ?? ""),
      preferredStaff: String(form.get("preferredStaff") ?? ""),
      preferredService: String(form.get("preferredService") ?? ""),
      source: String(form.get("source") ?? "Walk-in") as Source,
      marketingConsent: form.get("marketingConsent") === "on",
      notes: String(form.get("notes") ?? ""),
      createdAt: new Date().toISOString().split("T")[0],
    };
    const previous = customers.find(c => c.id === editor.id);
    if (previous) { entry.avatar = previous.avatar; }
    const next = previous ? customers.map(c => c.id === entry.id ? entry : c) : [...customers, entry];
    setCustomers(next);
    persist(next);
    setSelected(entry.id);
    setEditor(null);
    showToast("Customer saved in this browser.");
  }

  function handleRowAction(action: string, customer: Customer) {
    setSelected(customer.id);
    setMenuFor(null);
    if (action === "edit") openEditor("Edit Customer", customer);
    if (action === "view") selectCustomer(customer.id);
    if (action === "delete") {
      if (!window.confirm(`Delete customer ${customer.name}?`)) return;
      const next = customers.filter(c => c.id !== customer.id);
      setCustomers(next);
      persist(next);
      showToast("Customer deleted.");
    }
  }

  function exportCsv() {
    const quote = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
    const csv = [
      ["Name", "Phone", "Email", "Gender", "DOB", "City", "Status", "Visits", "Spend", "Points", "Last Visit", "Source"],
      ...filtered.map(c => [
        c.name, c.phone, c.email, c.gender, c.dateOfBirth, c.city,
        c.status, c.totalVisits, c.totalSpend, c.loyaltyPoints, c.lastVisit, c.source
      ])
    ].map(r => r.map(quote).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = `salondesk-customers-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Customers exported to CSV.");
  }

  const allChecked = pagedCustomers.length > 0 && pagedCustomers.every(c => checked.has(c.id));

  function toggleAll() {
    setChecked(prev => {
      const next = new Set(prev);
      if (allChecked) pagedCustomers.forEach(c => next.delete(c.id));
      else pagedCustomers.forEach(c => next.add(c.id));
      return next;
    });
  }

  function toggleOne(id: number) {
    setChecked(prev => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  function renderDetail() {
    const c = selectedCustomer;
    if (!c) {
      return <div className="customers-empty">Select a customer to view details.</div>;
    }
    const isKnown = c.id === KNOWN_CUSTOMER_ID;
    const facts = [
      { icon: <CalendarDays />, text: dateLabel(c.createdAt) },
      { icon: <Mail />, text: c.email },
      { icon: <Phone />, text: formatPhone(c.phone) },
      { icon: <MapPin />, text: `${c.address}, ${c.city} - ${c.pincode}, ${c.state}` },
      { icon: <Calendar />, text: `DOB: ${dateLabel(c.dateOfBirth)} (Age: ${ageFromDob(c.dateOfBirth)})` },
      { icon: <Tag />, text: `Source: ${c.source}` },
      { icon: <Shield />, text: c.marketingConsent ? "Marketing consent: Yes" : "Marketing consent: No" },
    ];
    const summary = [
      { icon: <CalendarDays />, label: "Total Visits", value: isKnown ? KNOWN_CUSTOMER.visits : c.totalVisits.toString() },
      { icon: <IndianRupee />, label: "Total Spend", value: isKnown ? KNOWN_CUSTOMER.spend : formatCurrency(c.totalSpend) },
      { icon: <CalendarDays />, label: "Last Visit", value: isKnown ? KNOWN_CUSTOMER.lastVisit : (c.lastVisit ? dateLabel(c.lastVisit) : "—") },
      { icon: <Star />, label: "Loyalty Points", value: isKnown ? KNOWN_CUSTOMER.points : c.loyaltyPoints.toLocaleString() },
    ];
    return (
      <>
        <div className="customer-header">
          {c.avatar ? <img src={c.avatar} alt={c.name} /> : <span className="customer-initials">{initials(c.name)}</span>}
          <div className="customer-info">
            <h3>{c.name}</h3>
            <p><span className="gender-badge {c.gender.toLowerCase()}">{c.gender}</span> <span className="status-badge {c.status.toLowerCase()}">{c.status}</span></p>
            <p>{c.email} · {formatPhone(c.phone)}</p>
            <p>{c.address}, {c.city} - {c.pincode}, {c.state}</p>
          </div>
          <div className="contact-actions">
            <button type="button" aria-label="Call" onClick={() => setInfo({ title: "Call", text: `Sample contact: ${c.phone}.` })}><Phone /></button>
            <button type="button" className="whatsapp" onClick={() => setInfo({ title: "WhatsApp", text: `Sample contact: ${c.phone}.` })}><MessageSquare /></button>
            <button type="button" onClick={() => setInfo({ title: "Message", text: `Sample contact: ${c.phone}.` })}><MessageCircle /></button>
          </div>
        </div>

        <div className="detail-facts">
          {facts.map((fact, i) => <div key={i}>{fact.icon}<span>{fact.text}</span></div>)}
          <div className="ok"><CircleCheck /><span>Status: <b className={`status-badge ${c.status.toLowerCase()}`}>{c.status}</b></span></div>
          <div className="ok"><CircleCheck /><span>Marketing: <b>{c.marketingConsent ? "Yes" : "No"}</b></span></div>
        </div>

        <div className="detail-actions">
          <button className="primary" onClick={() => openEditor("Edit Customer", c)}><Pencil /> Edit Customer</button>
          <button onClick={() => setInfo({ title: "History", text: "Visit history and invoices would appear here." })}><Clock /> History</button>
          <button onClick={() => setInfo({ title: "Loyalty", text: "Loyalty program details would appear here." })}><Star /> Loyalty</button>
          <button onClick={() => handleRowAction("delete", c)}><X /> Delete</button>
        </div>

        <div className="divider" />
        <h3 className="summary-title">Customer Summary</h3>
        <div className="summary-grid">
          {summary.map(s => (
            <div className="summary-box" key={s.label}>
              <div className="symbol">{s.icon}</div>
              <div><span>{s.label}</span><strong>{s.value}</strong></div>
            </div>
          ))}
        </div>
        <div className="divider" style={{ margin: "0.6875em 0 0.5em" }} />
        <label className="notes-title"><Tag /> Notes</label>
        <textarea className="notes" placeholder="Add notes…" value={c.notes} onChange={e => { const next = customers.map(x => x.id === c.id ? { ...x, notes: e.target.value } : x); setCustomers(next); persist(next); }} />
      </>
    );
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="customers-page">
      <div className="customers-page-head">
        <div>
          <h1>All Customers</h1>
          <p>Manage customer profiles, visits, spend & loyalty.</p>
        </div>
        <div className="customers-head-actions">
          <button className="primary" onClick={() => openEditor("New Customer")}><Plus className="size-4" /> Add Customer</button>
          <button onClick={exportCsv}><Download className="size-4" /> Export</button>
        </div>
      </div>

      <div className="customers-toolbar">
        <label className="customers-search">
          <Search className="size-4" />
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name, phone, email, city, tags..." />
        </label>
        <div className="customers-filters">
          <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1); }}>
            <option>All Status</option>
            {STATUS_OPTIONS.map(s => <option key={s}>{s}</option>)}
          </select>
          <select value={genderFilter} onChange={e => { setGenderFilter(e.target.value); setPage(1); }}>
            <option>All Gender</option>
            {GENDER_OPTIONS.map(g => <option key={g}>{g}</option>)}
          </select>
          <select value={cityFilter} onChange={e => { setCityFilter(e.target.value); setPage(1); }}>
            <option>All Cities</option>
            {allCities.map(c => <option key={c}>{c}</option>)}
          </select>
          <select value={sourceFilter} onChange={e => { setSourceFilter(e.target.value); setPage(1); }}>
            <option>All Sources</option>
            {SOURCE_OPTIONS.map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>

      <div className="customers-workspace">
        <section className="customers-panel">
          <div className="customers-table-wrap">
            <table className="customers-table">
              <thead>
                <tr>
                  <th className="check-cell"><input type="checkbox" checked={allChecked} onChange={toggleAll} /></th>
                  <th><button className="sort-btn" onClick={() => { setSortField("name"); setSortAsc(!sortAsc); }}>Name <ArrowUpDown className="size-4" /></button></th>
                  <th><button className="sort-btn" onClick={() => { setSortField("phone"); setSortAsc(!sortAsc); }}>Phone <ArrowUpDown className="size-4" /></button></th>
                  <th><button className="sort-btn" onClick={() => { setSortField("email"); setSortAsc(!sortAsc); }}>Email <ArrowUpDown className="size-4" /></button></th>
                  <th>Gender</th>
                  <th>Age</th>
                  <th>City</th>
                  <th>Status</th>
                  <th>Visits</th>
                  <th>Spend</th>
                  <th>Points</th>
                  <th>Last Visit</th>
                  <th>Source</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedCustomers.map(c => (
                  <tr key={c.id} className={selected === c.id ? "selected" : ""} onClick={() => selectCustomer(c.id)}>
                    <td className="check-cell"><input type="checkbox" checked={checked.has(c.id)} onChange={() => toggleOne(c.id)} /></td>
                    <td className="name-cell">
                      {c.avatar ? <img src={c.avatar} alt="" /> : <span className="avatar-fallback">{initials(c.name)}</span>}
                      <div className="name-info">
                        <b>{c.name}</b>
                        {c.tags.length && <span className="tags">{c.tags.slice(0,2).map(t => <Tag className="size-3" key={t} />)} {c.tags.length > 2 && <span>+{c.tags.length - 2}</span>}</span>}
                      </div>
                    </td>
                    <td>{formatPhone(c.phone)}</td>
                    <td>{c.email}</td>
                    <td><span className={`gender-badge ${c.gender.toLowerCase()}`}>{c.gender}</span></td>
                    <td>{ageFromDob(c.dateOfBirth)}</td>
                    <td>{c.city}</td>
                    <td><span className={`status-badge ${c.status.toLowerCase()}`}>{c.status}</span></td>
                    <td>{c.totalVisits}</td>
                    <td>{formatCurrency(c.totalSpend)}</td>
                    <td>{c.loyaltyPoints.toLocaleString()}</td>
                    <td>{c.lastVisit ? dateLabel(c.lastVisit) : "—"}</td>
                    <td><span className="source-badge">{c.source}</span></td>
                    <td className="actions-cell" onClick={e => e.stopPropagation()}>
                      <button aria-label={`Edit ${c.name}`} onClick={() => openEditor("Edit Customer", c)}><Pencil className="size-4" /></button>
                      <button aria-label={`View ${c.name}`} onClick={() => selectCustomer(c.id)}><Eye className="size-4" /></button>
                      <div className="row-menu-wrap">
                        <button aria-label="More" aria-expanded={menuFor === c.id} onClick={() => setMenuFor(menuFor === c.id ? null : c.id)}><MoreHorizontal className="size-4" /></button>
                        {menuFor === c.id && (
                          <div className="row-menu" role="menu">
                            <button role="menuitem" onClick={() => handleRowAction("view", c)}><Eye className="size-4" /> View details</button>
                            <button role="menuitem" onClick={() => handleRowAction("edit", c)}><Pencil className="size-4" /> Edit customer</button>
                            <button role="menuitem" onClick={() => handleRowAction("delete", c)}><X className="size-4" /> Delete</button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pagedCustomers.length === 0 && <div className="customers-empty">No customers found.</div>}
          </div>

          <div className="customers-pagination">
            <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} customers</span>
            <div className="page-buttons">
              <button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="size-4" /></button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <button key={p} className={p === currentPage ? "active" : ""} onClick={() => setPage(p)}>{p}</button>
              ))}
              <button disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight className="size-4" /></button>
            </div>
            <select value={rowsPerPage} onChange={e => { setRowsPerPage(Number(e.target.value)); setPage(1); }}>
              {ROWS_OPTIONS.map(n => <option key={n}>{n} per page</option>)}
            </select>
          </div>
        </section>

        <aside className="customers-detail" ref={detailRef}>
          <div className="customers-detail-header"><h2>Customer Details</h2><button onClick={() => setSelected(null)}><X className="size-5" /></button></div>
          <div className="customers-detail-body">{renderDetail()}</div>
        </aside>
      </div>

      {/* Editor dialog */}
      {editor && (
        <div className="customers-dialog-backdrop" onClick={e => { if (e.target === e.currentTarget) setEditor(null); }}>
          <div className="customers-dialog" role="dialog" aria-modal="true" aria-labelledby="cust-editor-title">
            <button className="dialog-close" onClick={() => setEditor(null)}><X className="size-5" /></button>
            <h2 id="cust-editor-title">{editor.mode}</h2>
            <form className="customers-form" onSubmit={saveEditor}>
              <div className="form-grid">
                <label>Name<input name="name" required placeholder="Full name" defaultValue={editor.name} /></label>
                <label>Phone<input name="phone" required placeholder="+91 98765 43210" defaultValue={editor.phone} /></label>
              </div>
              <div className="form-grid">
                <label>Email<input name="email" type="email" placeholder="email@example.com" defaultValue={editor.email} /></label>
                <label>Gender<select name="gender" defaultValue={editor.gender}>{GENDER_OPTIONS.map(g => <option key={g}>{g}</option>)}</select></label>
              </div>
              <div className="form-grid">
                <label>Date of Birth<input name="dateOfBirth" type="date" defaultValue={editor.dateOfBirth} /></label>
                <label>Status<select name="status" defaultValue={editor.status}>{STATUS_OPTIONS.map(s => <option key={s}>{s}</option>)}</select></label>
              </div>
              <label>Address<input name="address" placeholder="Street address" defaultValue={editor.address} /></label>
              <div className="form-grid">
                <label>City<input name="city" defaultValue={editor.city} /></label>
                <label>State<input name="state" defaultValue={editor.state} /></label>
                <label>Pincode<input name="pincode" placeholder="411001" defaultValue={editor.pincode} /></label>
              </div>
              <div className="form-grid">
                <label>Total Visits<input name="totalVisits" type="number" min="0" defaultValue={editor.totalVisits} /></label>
                <label>Total Spend<input name="totalSpend" type="number" min="0" defaultValue={editor.totalSpend} /></label>
              </div>
              <div className="form-grid">
                <label>Loyalty Points<input name="loyaltyPoints" type="number" min="0" defaultValue={editor.loyaltyPoints} /></label>
                <label>Last Visit<input name="lastVisit" type="date" defaultValue={editor.lastVisit} /></label>
              </div>
              <div className="form-grid">
                <label>Preferred Staff<input name="preferredStaff" placeholder="Aman" defaultValue={editor.preferredStaff} /></label>
                <label>Preferred Service<input name="preferredService" placeholder="Haircut" defaultValue={editor.preferredService} /></label>
              </div>
              <div className="form-grid">
                <label>Source<select name="source" defaultValue={editor.source}>{SOURCE_OPTIONS.map(s => <option key={s}>{s}</option>)}</select></label>
                <label>Marketing Consent<input name="marketingConsent" type="checkbox" defaultChecked={editor.marketingConsent} /></label>
              </div>
              <label>Tags (comma separated)<input name="tags" placeholder="VIP, Hair, Colour" defaultValue={editor.tags.join(", ")} /></label>
              <label>Notes<textarea name="notes" rows={3} defaultValue={editor.notes} /></label>
              <div className="form-actions"><button type="button" onClick={() => setEditor(null)}>Cancel</button><button type="submit" className="primary">Save Customer</button></div>
            </form>
          </div>
        </div>
      )}

      {/* Info dialog */}
      {info && (
        <div className="customers-dialog-backdrop" onClick={e => { if (e.target === e.currentTarget) setInfo(null); }}>
          <div className="customers-dialog" role="dialog" aria-modal="true">
            <button className="dialog-close" onClick={() => setInfo(null)}><X className="size-5" /></button>
            <h2>{info.title}</h2>
            <p>{info.text}</p>
            <div className="form-actions"><button className="primary" onClick={() => setInfo(null)}>Close</button></div>
          </div>
        </div>
      )}

      {toast && <div className="customers-toast">{toast}</div>}
    </div>
  );
}

export default CustomersPage;