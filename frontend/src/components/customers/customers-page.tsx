"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  IndianRupee,
  Mail,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Phone,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { CustomersPageHeader } from "./customers-page-header";
import { apiFetch } from "@/lib/auth-client";
import { useConfirmStore } from "@/store/confirmStore";
import { avatarColor } from "@/lib/avatarColor";
import "../../styles/customers.css";
import "../../styles/customers-header.css";

interface ApiCustomer {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  gender: string | null;
  dob: string | null;
  notes: string | null;
  createdAt: string;
  visits: number;
  totalSpend: number;
  lastVisit: string | null;
}

interface ApiCustomerAppointment {
  id: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  status: string;
  totalPrice: number;
  staffName: string | null;
  services: string;
}

const STATUS_LABELS: Record<string, string> = {
  confirmed: "Confirmed",
  waiting: "Waiting",
  completed: "Completed",
  cancelled: "Cancelled",
  "no-show": "No-Show",
};
const ROWS_OPTIONS = [10, 25, 50, 100];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function shortDate(date: string): string {
  return new Date(`${date}T12:00:00`)
    .toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function formatCurrency(amount: number): string {
  return "₹" + amount.toLocaleString("en-IN");
}

function formatTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const hour = h % 24;
  return `${String(hour % 12 || 12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
}

function initials(name: string): string {
  // Single initial: the first letter of the name only.
  return (name.trim()[0] ?? "?").toUpperCase();
}

function ageFromDob(dob: string): number {
  const today = new Date();
  const birth = new Date(`${dob}T12:00:00`);
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function CustomersPage() {
  const [customers, setCustomers] = useState<ApiCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [genderFilter, setGenderFilter] = useState("All Gender");
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ customer: ApiCustomer; appointments: ApiCustomerAppointment[] } | null>(null);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [page, setPage] = useState(1);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 920);
  const [showDetailModal, setShowDetailModal] = useState(false);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const detailRef = useRef<HTMLElement>(null);
  const confirmDialog = useConfirmStore((store) => store.confirm);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  // Customers load once (named function + direct call — inline
  // `void (async …)()` effects are dropped from client bundles).
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const data = await apiFetch<{ customers: ApiCustomer[] }>("/api/v1/customers");
        if (active) setCustomers(data.customers);
      } catch {
        if (active) showToast("Could not load customers.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  // The selected customer's details + appointment history. The loading state
  // is derived (detail not matching the selection yet), so the effect itself
  // never calls setState synchronously.
  useEffect(() => {
    if (!selected) return;
    let active = true;
    async function load() {
      try {
        const data = await apiFetch<{ customer: ApiCustomer; appointments: ApiCustomerAppointment[] }>(
          `/api/v1/customers/${selected}`,
        );
        if (active) setDetail(data);
      } catch {
        if (active) showToast("Could not load the customer details.");
      }
    }
    load();
    return () => { active = false; };
  }, [selected]);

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

  // Close the row menu on Escape.
  useEffect(() => {
    if (menuFor === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuFor(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuFor]);

  const genderOptions = useMemo(
    () => [...new Set(customers.map((c) => c.gender).filter((g): g is string => Boolean(g)))].sort(),
    [customers],
  );

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return customers.filter((c) =>
      (genderFilter === "All Gender" || c.gender === genderFilter) &&
      (!q || [c.name, c.phone, c.email ?? ""].join(" ").toLowerCase().includes(q)),
    );
  }, [customers, query, genderFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const pagedCustomers = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  function selectCustomer(id: string) {
    setSelected(id);
    setMenuFor(null);
    if (isMobile) {
      setShowDetailModal(true);
    } else {
      detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  async function reload() {
    try {
      const data = await apiFetch<{ customers: ApiCustomer[] }>("/api/v1/customers");
      setCustomers(data.customers);
    } catch {
      // keep the current list if the refresh fails
    }
  }

  async function handleDelete(customer: ApiCustomer) {
    setMenuFor(null);
    const confirmed = await confirmDialog({
      title: "Delete customer?",
      message: `${customer.name}'s record will be removed. Their past appointments stay, but without the customer's name.`,
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/v1/customers/${customer.id}`, { method: "DELETE" });
      if (selected === customer.id) setSelected(null);
      await reload();
      showToast("Customer deleted.");
    } catch {
      showToast("Could not delete the customer.");
    }
  }

  function exportCsv() {
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [
      ["Name", "Phone", "Email", "Gender", "DOB", "Visits", "Total Spend", "Last Visit", "Added On"],
      ...filtered.map((c) => [
        c.name, c.phone, c.email ?? "", c.gender ?? "", c.dob ?? "",
        c.visits, c.totalSpend, c.lastVisit ?? "", c.createdAt,
      ]),
    ].map((row) => row.map(quote).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `salondesk-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Customers exported to CSV.");
  }

  // -------------------------------------------------------------------------
  // Details panel
  // -------------------------------------------------------------------------

  function renderDetail() {
    if (!selected) {
      return <div className="customers-empty">Select a customer to view details.</div>;
    }
    // Stale or missing detail while the fetch for this selection is in flight.
    if (!detail || detail.customer.id !== selected) {
      return <SkeletonLoader variant="inline" label="Loading customer" />;
    }
    const c = detail.customer;
    const facts = [
      { icon: <Phone aria-hidden="true" />, text: c.phone },
      { icon: <Mail aria-hidden="true" />, text: c.email || "No email" },
      ...(c.dob
        ? [{ icon: <Calendar aria-hidden="true" />, text: `DOB: ${shortDate(c.dob)} (Age: ${ageFromDob(c.dob)})` }]
        : []),
      { icon: <CalendarDays aria-hidden="true" />, text: `Customer since ${shortDate(c.createdAt)}` },
      ...(c.notes ? [{ icon: <MessageCircle aria-hidden="true" />, text: c.notes }] : []),
    ];
    const summary = [
      { icon: <CalendarDays aria-hidden="true" />, label: "Total Visits", value: String(c.visits) },
      { icon: <IndianRupee aria-hidden="true" />, label: "Total Spend", value: formatCurrency(c.totalSpend) },
      { icon: <Clock aria-hidden="true" />, label: "Last Visit", value: c.lastVisit ? shortDate(c.lastVisit) : "—" },
    ];
    return (
      <>
        <div className="customer-header">
          <span className="customer-initials" style={{ background: avatarColor(c.phone ?? c.id), color: "#fff" }}>
            {initials(c.name)}
          </span>
          <div className="customer-info">
            <h3>{c.name}</h3>
            {c.gender && <p><span className={`gender-badge ${c.gender.toLowerCase().replace(/\s+/g, "-")}`}>{c.gender}</span></p>}
            <p>{c.phone}</p>
          </div>
          <div className="contact-actions">
            <button type="button" aria-label="Call" onClick={() => { window.location.href = `tel:${c.phone}`; }}><Phone aria-hidden="true" /></button>
            <button type="button" aria-label="WhatsApp" className="whatsapp" onClick={() => window.open(`https://wa.me/${c.phone.replace(/\D/g, "")}`, "_blank", "noopener")}><MessageSquare aria-hidden="true" /></button>
          </div>
        </div>

        <div className="detail-facts">
          {facts.map((fact, i) => <div key={i}>{fact.icon}<span>{fact.text}</span></div>)}
        </div>

        <div className="detail-actions">
          <button type="button" onClick={() => handleDelete(c)}><Trash2 aria-hidden="true" /> Delete Customer</button>
        </div>

        <div className="divider" />
        <h3 className="summary-title">Customer Summary</h3>
        <div className="summary-grid">
          {summary.map((s) => (
            <div className="summary-box" key={s.label}>
              <div className="symbol">{s.icon}</div>
              <div><span>{s.label}</span><strong>{s.value}</strong></div>
            </div>
          ))}
        </div>

        <div className="divider" style={{ margin: "0.6875em 0 0.5em" }} />
        <h3 className="summary-title">Appointment History</h3>
        {detail.appointments.length === 0 ? (
          <p className="customers-empty" style={{ padding: "0.75em 0" }}>No appointments yet.</p>
        ) : (
          <ul className="customer-history">
            {detail.appointments.map((a) => (
              <li key={a.id}>
                <div className="customer-history-main">
                  <strong>{a.services || "Appointment"}</strong>
                  <small>
                    {shortDate(a.date)} · {formatTime(a.startTime)} · {a.durationMinutes} min
                    {a.staffName ? ` · ${a.staffName}` : ""}
                  </small>
                </div>
                <div className="customer-history-side">
                  <b>{formatCurrency(a.totalPrice)}</b>
                  <span className={`list-status ${a.status}`}>{STATUS_LABELS[a.status] ?? a.status}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="customers-page">
      <CustomersPageHeader
        onExport={exportCsv}
        onSearchChange={(value) => { setQuery(value); setPage(1); }}
        searchQuery={query}
        onGenderFilterChange={(value) => { setGenderFilter(value); setPage(1); }}
        genderFilter={genderFilter}
        genders={genderOptions}
      />

      <div className="customers-workspace">
        <section className="customers-panel">
          <div className="customers-table-wrap">
            <table className="customers-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Email</th>
                  <th>Gender</th>
                  <th>Age</th>
                  <th>Visits</th>
                  <th>Spend</th>
                  <th>Last Visit</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedCustomers.map((c) => (
                  <tr key={c.id} className={selected === c.id ? "selected" : ""} onClick={() => selectCustomer(c.id)}>
                    <td className="name-cell">
                      <span className="avatar-fallback" style={{ background: avatarColor(c.phone ?? c.id), color: "#fff" }}>
                        {initials(c.name)}
                      </span>
                      <div className="name-info"><b>{c.name}</b></div>
                    </td>
                    <td>{c.phone}</td>
                    <td>{c.email || "—"}</td>
                    <td>{c.gender ? <span className={`gender-badge ${c.gender.toLowerCase().replace(/\s+/g, "-")}`}>{c.gender}</span> : "—"}</td>
                    <td>{c.dob ? ageFromDob(c.dob) : "—"}</td>
                    <td>{c.visits}</td>
                    <td>{formatCurrency(c.totalSpend)}</td>
                    <td>{c.lastVisit ? shortDate(c.lastVisit) : "—"}</td>
                    <td className="actions-cell" onClick={(e) => e.stopPropagation()}>
                      <button type="button" aria-label={`View ${c.name}`} onClick={() => selectCustomer(c.id)}><Eye className="size-4" aria-hidden="true" /></button>
                      <div className="row-menu-wrap">
                        <button type="button" aria-label="More" aria-expanded={menuFor === c.id} onClick={() => setMenuFor(menuFor === c.id ? null : c.id)}><MoreHorizontal className="size-4" aria-hidden="true" /></button>
                        {menuFor === c.id && (
                          <div className="row-menu" role="menu">
                            <button type="button" role="menuitem" onClick={() => selectCustomer(c.id)}><Eye className="size-4" aria-hidden="true" /> View details</button>
                            <button type="button" role="menuitem" className="danger" onClick={() => handleDelete(c)}><Trash2 className="size-4" aria-hidden="true" /> Delete customer</button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {loading && <SkeletonLoader variant="table" label="Loading customers" rows={5} />}
            {!loading && pagedCustomers.length === 0 && (
              <div className="customers-empty">
                <Users className="size-5" aria-hidden="true" />
                <p>No customers yet. They appear here automatically when appointments are booked.</p>
              </div>
            )}
          </div>

          <div className="customers-pagination">
            <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} customers</span>
            <div className="page-buttons">
              <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="size-4" aria-hidden="true" /></button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button key={p} type="button" className={p === currentPage ? "active" : ""} onClick={() => setPage(p)}>{p}</button>
              ))}
              <button type="button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight className="size-4" aria-hidden="true" /></button>
            </div>
            <label className="rows-select">Rows per page:{" "}
              <select aria-label="Rows per page" value={rowsPerPage} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }}>
                {ROWS_OPTIONS.map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
          </div>
        </section>

        {!isMobile && (
          <aside className="customers-detail" ref={detailRef}>
            <div className="customers-detail-header">
              <h2>Customer Details</h2>
              <button type="button" aria-label="Close details" onClick={() => setSelected(null)}><X className="size-5" aria-hidden="true" /></button>
            </div>
            <div className="customers-detail-body">{renderDetail()}</div>
          </aside>
        )}
      </div>

      {isMobile && selected && showDetailModal && (
        <div
          className="customers-modal-backdrop"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setShowDetailModal(false); }}
        >
          <div className="customers-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="customers-modal-title">
            <div className="customers-modal-header">
              <h2 id="customers-modal-title">Customer Details</h2>
              <button type="button" aria-label="Close preview" onClick={() => setShowDetailModal(false)}>
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <div className="customers-modal-body">{renderDetail()}</div>
            <div className="customers-modal-foot">
              <button type="button" onClick={() => setShowDetailModal(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="customers-toast" role="status">{toast}</div>}
    </div>
  );
}

export default CustomersPage;