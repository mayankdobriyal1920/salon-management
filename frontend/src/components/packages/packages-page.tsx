"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Download,
  Hand,
  History,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  Scissors,
  Search,
  Sparkles,
  Tag,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { SectionTabs } from "@/components/layout/section-tabs";
import { useConfirmStore } from "@/store/confirmStore";
import "../../styles/packages.css";

// ---------------------------------------------------------------------------
// Types & seed data (UI phase — the API lands in the next step)
// ---------------------------------------------------------------------------

type PackageKind = "package" | "offer";
type PackageStatus = "Active" | "Draft" | "Inactive";

interface PackageRecord {
  id: number;
  name: string;
  description: string;
  category: string;
  /** Sale price in rupees. */
  price: number;
  /** Original (pre-discount) price in rupees. */
  originalPrice: number;
  validityMonths: number;
  servicesCount: number;
  sold: number;
  redeemed: number;
  status: PackageStatus;
  kind: PackageKind;
  /** YYYY-MM-DD — the date the range filter works on. */
  date: string;
}

const CATEGORIES = ["Hair", "Skin", "Nails", "Grooming", "Bridal"];
const STATUSES: PackageStatus[] = ["Active", "Draft", "Inactive"];
const ROWS_OPTIONS = [6, 12, 24];
const STORAGE_KEY = "salondesk-packages-offers-v1";

const CATEGORY_STYLE: Record<string, { icon: LucideIcon; background: string; color: string }> = {
  Hair: { icon: Scissors, background: "var(--primary-soft)", color: "var(--primary)" },
  Skin: { icon: Sparkles, background: "var(--primary-soft)", color: "var(--category-skin)" },
  Nails: { icon: Hand, background: "var(--info-soft)", color: "var(--category-nail)" },
  Grooming: { icon: UserRound, background: "var(--warning-soft)", color: "var(--warning-text)" },
  Bridal: { icon: Crown, background: "var(--success-soft)", color: "var(--success-text)" },
};

const STATUS_TONE: Record<PackageStatus, string> = {
  Active: "active",
  Draft: "draft",
  Inactive: "inactive",
};

// Base rows from the design reference:
// [name, description, price, originalPrice, months, services, sold, redeemed, category]
const BASE_ROWS: Array<[string, string, number, number, number, number, number, number, string]> = [
  ["Hair Care Package", "Haircut + Hair Spa + Styling (3 Sessions)", 2999, 3999, 3, 3, 286, 242, "Hair"],
  ["Skin Glow Package", "Cleanup + Face Massage + Facial (3 Sessions)", 4499, 5999, 3, 3, 198, 173, "Skin"],
  ["Manicure & Pedicure Combo", "Manicure + Pedicure (2 Sessions)", 1599, 1999, 2, 2, 312, 289, "Nails"],
  ["Grooming Essentials", "Haircut + Beard Styling + Cleanup (5 Sessions)", 3499, 4999, 6, 3, 144, 126, "Grooming"],
  ["Hair Colour Package", "Global Colour + Hair Spa (2 Sessions)", 5999, 7499, 3, 2, 0, 0, "Hair"],
  ["Bridal Makeover Package", "Makeup + Hair Styling + Trial (1 Session)", 12999, 15999, 1, 3, 46, 43, "Bridal"],
];

const EXTRA_PACKAGES = [
  "Hair Repair Ritual", "Radiance Facial", "Nail Spa Duo",
  "Classic Grooming", "Balayage & Spa", "Engagement Look",
];
const EXTRA_PACKAGE_USED = [71, 66, 72, 60, 75, 69];
const EXTRA_OFFERS = [
  "Midweek Hair Special", "Glow Day Offer", "Nail Studio Special", "Weekend Grooming",
  "Winter Colour Offer", "Bridal Season Offer", "First Visit Hair Offer", "Festive Facial",
];

function isoOffset(days: number): string {
  const t = new Date();
  t.setDate(t.getDate() + days);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

function discountOf(price: number, originalPrice: number): number {
  if (!originalPrice) return 0;
  return Math.max(0, Math.round(100 - (100 * price) / originalPrice));
}

function buildSeed(): PackageRecord[] {
  const records: PackageRecord[] = [];
  let id = 0;
  const make = (
    row: typeof BASE_ROWS[number], rowIndex: number, kind: PackageKind, name?: string,
    sold = row[6], redeemed = row[7],
  ): PackageRecord => {
    id += 1;
    return {
      id,
      name: name ?? row[0],
      description: row[1],
      category: row[8],
      price: row[2],
      originalPrice: row[3],
      validityMonths: row[4],
      servicesCount: row[5],
      sold,
      redeemed,
      // The hair colour package ships as a draft, like the reference.
      status: rowIndex === 4 && !name && kind === "package" ? "Draft" : "Active",
      kind,
      // Seed dates sit inside the default 12-day filter window.
      date: isoOffset(kind === "offer" ? -(7 - rowIndex) - 2 : -(11 - rowIndex)),
    };
  };

  BASE_ROWS.forEach((row, index) => records.push(make(row, index, "package")));
  EXTRA_PACKAGES.forEach((name, index) => {
    records.push(make(BASE_ROWS[index], index + 6, "package", name, 85, EXTRA_PACKAGE_USED[index]));
  });
  EXTRA_OFFERS.forEach((name, index) => {
    records.push(make(BASE_ROWS[index % BASE_ROWS.length], index, "offer", name));
  });
  return records;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function shortDate(date: string): string {
  return new Date(`${date}T12:00:00`)
    .toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function codeOf(record: PackageRecord): string {
  return `${record.kind === "offer" ? "OFF" : "PKG"}-${String(record.id).padStart(3, "0")}`;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function PackagesPage() {
  const [records, setRecords] = useState<PackageRecord[]>(buildSeed);
  const [tab, setTab] = useState<PackageKind>("package");
  const [category, setCategory] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [query, setQuery] = useState("");
  const [start, setStart] = useState(() => isoOffset(-11));
  const [end, setEnd] = useState(() => isoOffset(0));
  const [dateDraft, setDateDraft] = useState({ start: "", end: "" });
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(6);
  const [listView, setListView] = useState(false);

  const [editing, setEditing] = useState<PackageRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [viewing, setViewing] = useState<PackageRecord | null>(null);
  const [datesOpen, setDatesOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmDialog = useConfirmStore((store) => store.confirm);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  // Restore saved records once on mount (queueMicrotask keeps the first
  // render identical to the server's for clean hydration).
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as PackageRecord[];
          if (Array.isArray(parsed) && parsed.length) setRecords(parsed);
        }
      } catch {
        // fall back to the seed data
      }
    });
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  // Close open dialogs on Escape.
  useEffect(() => {
    const open = formOpen || viewing !== null || datesOpen || reportOpen;
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFormOpen(false);
        setViewing(null);
        setDatesOpen(false);
        setReportOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [formOpen, viewing, datesOpen, reportOpen]);

  function persist(next: PackageRecord[]) {
    setRecords(next);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* unavailable */ }
  }

  const tabRecords = useMemo(() => records.filter((r) => r.kind === tab), [records, tab]);

  const stats = useMemo(() => {
    const packages = records.filter((r) => r.kind === "package");
    const offers = records.filter((r) => r.kind === "offer");
    return {
      packages: packages.length,
      offers: offers.length,
      // Sales metrics are sample dashboard values until the reporting API is connected.
      sales: 1_284_500,
      redemptions: 1_286,
    };
  }, [records]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tabRecords.filter((r) =>
      (!category || r.category === category) &&
      (!statusFilter || r.status === statusFilter) &&
      r.date >= start && r.date <= end &&
      (!q || `${r.name} ${r.description} ${codeOf(r)}`.toLowerCase().includes(q)),
    );
  }, [tabRecords, category, statusFilter, start, end, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const pagedRecords = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  function changeTab(next: PackageKind) {
    setTab(next);
    setPage(1);
    setCategory("");
    setStatusFilter("");
    setQuery("");
  }

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
    setViewing(null);
  }

  function openEdit(record: PackageRecord) {
    setEditing(record);
    setFormOpen(true);
    setViewing(null);
  }

  function saveRecord(values: {
    kind: PackageKind; name: string; description: string; category: string;
    originalPrice: number; price: number; validityMonths: number; servicesCount: number;
  }) {
    if (editing) {
      persist(records.map((r) => (r.id === editing.id ? { ...r, ...values } : r)));
      showToast(`${values.name} updated.`);
    } else {
      const nextId = records.reduce((max, r) => Math.max(max, r.id), 0) + 1;
      const record: PackageRecord = {
        id: nextId,
        ...values,
        sold: 0,
        redeemed: 0,
        status: "Active",
        date: isoOffset(0),
      };
      persist([record, ...records]);
      setTab(values.kind);
      showToast(`${values.name} created.`);
    }
    setFormOpen(false);
    setEditing(null);
  }

  function toggleStatus(record: PackageRecord) {
    const next = record.status === "Active" ? "Inactive" : "Active";
    persist(records.map((r) => (r.id === record.id ? { ...r, status: next } : r)));
    showToast(`${record.name} is now ${next.toLowerCase()}.`);
  }

  function duplicate(record: PackageRecord) {
    const nextId = records.reduce((max, r) => Math.max(max, r.id), 0) + 1;
    persist([
      { ...record, id: nextId, name: `${record.name} copy`, status: "Draft", sold: 0, redeemed: 0 },
      ...records,
    ]);
    changeTab(record.kind);
    showToast(`${record.name} duplicated as a draft.`);
  }

  async function handleDelete(record: PackageRecord) {
    const confirmed = await confirmDialog({
      title: `Delete ${record.kind}?`,
      message: `${codeOf(record)} · ${record.name} will be permanently removed.`,
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!confirmed) return;
    persist(records.filter((r) => r.id !== record.id));
    setViewing(null);
    showToast(`${record.name} deleted.`);
  }

  function exportCsv() {
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [
      ["Code", "Name", "Category", "Price", "Status", "Sold", "Redeemed"],
      ...filtered.map((r) => [codeOf(r), r.name, r.category, r.price, r.status, r.sold, r.redeemed]),
    ].map((row) => row.map(quote).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = tab === "offer" ? "offers.csv" : "packages.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast(`${tab === "offer" ? "Offers" : "Packages"} exported.`);
  }

  const STATS = [
    { label: "Total Packages", icon: Layers, value: String(stats.packages) },
    { label: "Total Offers", icon: Tag, value: String(stats.offers) },
    { label: "Total Sales", icon: BarChart3, value: money(stats.sales) },
    { label: "Total Redemptions", icon: History, value: stats.redemptions.toLocaleString("en-IN") },
  ];

  return (
    <div className="packages-page">
      {/* Intro ------------------------------------------------------------ */}
      <section className="pk-intro">
        <div>
          <h1>Packages &amp; Offers</h1>
          <p>Create and manage service packages and promotional offers to boost sales and customer retention.</p>
        </div>
        <div className="pk-actions">
          <button type="button" onClick={() => setReportOpen(true)}>
            <BarChart3 aria-hidden="true" /> Reports
          </button>
          <button type="button" onClick={exportCsv}>
            <Download aria-hidden="true" /> Export
          </button>
          <button type="button" className="pk-primary" onClick={openCreate}>
            <Plus aria-hidden="true" /> Create Package / Offer
          </button>
        </div>
      </section>

      {/* Stats -------------------------------------------------------------- */}
      <section className="pk-stats">
        {STATS.map(({ label, icon: Icon, value }) => (
          <div className="pk-stat" key={label}>
            <span className="pk-stat-icon"><Icon aria-hidden="true" /></span>
            <div>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          </div>
        ))}
      </section>

      {/* Inner menu (common component) -------------------------------------- */}
      <SectionTabs
        ariaLabel="Package sections"
        active={tab}
        onChange={(key) => {
          if (key === "package" || key === "offer") changeTab(key);
        }}
        tabs={[
          { key: "package", label: "Packages", icon: Layers, count: stats.packages },
          { key: "offer", label: "Offers", icon: Tag, count: stats.offers },
        ]}
      />

      <section className="pk-panel">
        {/* Filters ---------------------------------------------------------- */}
        <div className="pk-filters">
          <select aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select aria-label="Status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="">All Status</option>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <button
            type="button"
            className="pk-period"
            onClick={() => { setDateDraft({ start, end }); setDatesOpen(true); }}
          >
            <CalendarDays aria-hidden="true" />
            <span>{shortDate(start)} – {shortDate(end)}</span>
          </button>
          <label className="pk-search">
            <Search aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }}
              placeholder={`Search by ${tab === "offer" ? "offer" : "package"} name, service, or code...`}
              aria-label="Search packages and offers"
            />
          </label>
          <div className="pk-view-toggle">
            <button type="button" aria-label="Grid view" className={listView ? "" : "active"} onClick={() => setListView(false)}>
              <Layers aria-hidden="true" />
            </button>
            <button type="button" aria-label="List view" className={listView ? "active" : ""} onClick={() => setListView(true)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M3 5h.01" /><path d="M3 12h.01" /><path d="M3 19h.01" />
                <path d="M8 5h13" /><path d="M8 12h13" /><path d="M8 19h13" />
              </svg>
            </button>
          </div>
        </div>

        {/* Cards / list ------------------------------------------------------ */}
        {!listView ? (
          <div className="pk-cards">
            {pagedRecords.map((record) => {
              const cat = CATEGORY_STYLE[record.category] ?? CATEGORY_STYLE.Hair;
              const active = record.status === "Active";
              return (
                <article className="pk-card" key={record.id}>
                  <div className="pk-card-info">
                    <span className="pk-cat-tile" style={{ background: cat.background, color: cat.color }}>
                      <cat.icon aria-hidden="true" />
                    </span>
                    <div className="pk-card-body">
                      <div className="pk-card-top">
                        <h2 title={record.name}>{record.name}</h2>
                        <span className={`pk-badge ${STATUS_TONE[record.status]}`}>{record.status}</span>
                      </div>
                      <div className="pk-desc" title={record.description}>{record.description}</div>
                      <div className="pk-price">
                        <strong>{money(record.price)}</strong>
                        {record.originalPrice > record.price && <s>{money(record.originalPrice)}</s>}
                        {record.originalPrice > record.price && (
                          <span className="pk-off">{discountOf(record.price, record.originalPrice)}% OFF</span>
                        )}
                      </div>
                      <div className="pk-details">
                        <span><CalendarDays aria-hidden="true" /> Validity: {record.validityMonths} Month{record.validityMonths === 1 ? "" : "s"}</span>
                        <span><Layers aria-hidden="true" /> Services: {record.servicesCount}</span>
                        <span><UserRound aria-hidden="true" /> Sold: {record.sold}</span>
                        <span><History aria-hidden="true" /> Redeemed: {record.redeemed}</span>
                      </div>
                    </div>
                  </div>
                  <div className="pk-tools">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={active}
                      className={`pk-switch ${active ? "on" : ""}`}
                      onClick={() => toggleStatus(record)}
                    >
                      <i aria-hidden="true" /> {active ? "Active" : "Inactive"}
                    </button>
                    <button type="button" aria-label={`Edit ${record.name}`} onClick={() => openEdit(record)}><Pencil aria-hidden="true" /></button>
                    <button type="button" aria-label={`Duplicate ${record.name}`} onClick={() => duplicate(record)}><Copy aria-hidden="true" /></button>
                    <button type="button" aria-label={`More about ${record.name}`} onClick={() => setViewing(record)}><MoreHorizontal aria-hidden="true" /></button>
                  </div>
                </article>
              );
            })}
            {pagedRecords.length === 0 && (
              <p className="pk-nothing">
                No matches found.{" "}
                <button type="button" onClick={() => { setCategory(""); setStatusFilter(""); setQuery(""); }}>
                  Clear filters
                </button>
              </p>
            )}
          </div>
        ) : (
          <div className="pk-table-wrap">
            <table className="pk-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Validity</th>
                  <th>Sold</th>
                  <th>Redeemed</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedRecords.map((record) => (
                  <tr key={record.id}>
                    <td className="pk-code">{codeOf(record)}</td>
                    <td>
                      <b>{record.name}</b>
                      <small>{record.description}</small>
                    </td>
                    <td>{record.category}</td>
                    <td className="pk-amount">
                      {money(record.price)}
                      {record.originalPrice > record.price && <s>{money(record.originalPrice)}</s>}
                    </td>
                    <td>{record.validityMonths} mo</td>
                    <td>{record.sold}</td>
                    <td>{record.redeemed}</td>
                    <td><span className={`pk-badge ${STATUS_TONE[record.status]}`}>{record.status}</span></td>
                    <td className="pk-tools">
                      <button type="button" aria-label={`Edit ${record.name}`} onClick={() => openEdit(record)}><Pencil aria-hidden="true" /></button>
                      <button type="button" aria-label={`Duplicate ${record.name}`} onClick={() => duplicate(record)}><Copy aria-hidden="true" /></button>
                      <button type="button" aria-label={`More about ${record.name}`} onClick={() => setViewing(record)}><MoreHorizontal aria-hidden="true" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pagedRecords.length === 0 && <div className="pk-nothing">No matches found.</div>}
          </div>
        )}

        {/* Pagination -------------------------------------------------------- */}
        <footer className="pk-footer">
          <span>
            Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} –{" "}
            {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length}{" "}
            {tab === "offer" ? "offers" : "packages"}
          </span>
          <div className="pk-pages">
            <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>
              <ChevronLeft aria-hidden="true" />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button key={p} type="button" className={p === currentPage ? "active" : ""} onClick={() => setPage(p)}>{p}</button>
            ))}
            <button type="button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
          <label className="pk-size">
            Rows per page:{" "}
            <select aria-label="Rows per page" value={rowsPerPage} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }}>
              {ROWS_OPTIONS.map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
        </footer>
      </section>

      {/* Create / edit modal -------------------------------------------------- */}
      {formOpen && (
        <RecordFormModal
          record={editing}
          defaultKind={tab}
          onClose={() => { setFormOpen(false); setEditing(null); }}
          onSave={saveRecord}
        />
      )}

      {/* Details (more) modal -------------------------------------------------- */}
      {viewing && (
        <div className="pk-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setViewing(null); }}>
          <div className="pk-modal" role="dialog" aria-modal="true" aria-labelledby="pk-view-title">
            <header className="pk-modal-head">
              <h2 id="pk-view-title">{viewing.name}</h2>
              <button type="button" aria-label="Close" onClick={() => setViewing(null)}><X aria-hidden="true" /></button>
            </header>
            <div className="pk-modal-body">
              <p className="pk-view-meta">
                {codeOf(viewing)} · {viewing.category} ·{" "}
                <span className={`pk-badge ${STATUS_TONE[viewing.status]}`}>{viewing.status}</span>
              </p>
              <p className="pk-view-desc">{viewing.description}</p>
              <div className="pk-view-details">
                <span>Price: <b>{money(viewing.price)}</b></span>
                <span>Validity: <b>{viewing.validityMonths} month{viewing.validityMonths === 1 ? "" : "s"}</b></span>
                <span>Services: <b>{viewing.servicesCount}</b></span>
                <span>Sold: <b>{viewing.sold}</b></span>
                <span>Redeemed: <b>{viewing.redeemed}</b></span>
              </div>
              <div className="pk-view-actions">
                <button type="button" onClick={() => openEdit(viewing)}><Pencil aria-hidden="true" /> Edit</button>
                <button type="button" onClick={() => duplicate(viewing)}><Copy aria-hidden="true" /> Duplicate</button>
                <button type="button" className="danger" onClick={() => handleDelete(viewing)}>
                  <X aria-hidden="true" /> Delete {viewing.kind}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Date range modal -------------------------------------------------------- */}
      {datesOpen && (
        <div className="pk-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setDatesOpen(false); }}>
          <div className="pk-modal" role="dialog" aria-modal="true" aria-labelledby="pk-dates-title">
            <header className="pk-modal-head">
              <h2 id="pk-dates-title">Date range</h2>
              <button type="button" aria-label="Close" onClick={() => setDatesOpen(false)}><X aria-hidden="true" /></button>
            </header>
            <form
              className="pk-modal-body pk-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (dateDraft.start > dateDraft.end) {
                  showToast("Choose an end date on or after the start date.");
                  return;
                }
                setStart(dateDraft.start);
                setEnd(dateDraft.end);
                setPage(1);
                setDatesOpen(false);
              }}
            >
              <label>
                From
                <input type="date" required value={dateDraft.start} onChange={(e) => setDateDraft((d) => ({ ...d, start: e.target.value }))} />
              </label>
              <label>
                Through
                <input type="date" required value={dateDraft.end} onChange={(e) => setDateDraft((d) => ({ ...d, end: e.target.value }))} />
              </label>
              <button type="submit" className="pk-primary">Apply</button>
            </form>
          </div>
        </div>
      )}

      {/* Report modal ------------------------------------------------------------- */}
      {reportOpen && (
        <div className="pk-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setReportOpen(false); }}>
          <div className="pk-modal" role="dialog" aria-modal="true" aria-labelledby="pk-report-title">
            <header className="pk-modal-head">
              <h2 id="pk-report-title">Filtered report</h2>
              <button type="button" aria-label="Close" onClick={() => setReportOpen(false)}><X aria-hidden="true" /></button>
            </header>
            <div className="pk-modal-body">
              <p>
                {filtered.length} {tab === "offer" ? "offers" : "packages"} match the current filters ·{" "}
                {filtered.reduce((sum, r) => sum + r.sold, 0).toLocaleString("en-IN")} sold ·{" "}
                {filtered.reduce((sum, r) => sum + r.redeemed, 0).toLocaleString("en-IN")} redeemed ·{" "}
                {money(filtered.reduce((sum, r) => sum + r.price * r.sold, 0))} in sales.
              </p>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="pk-toast" role="status">{toast}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Create / edit form
// ---------------------------------------------------------------------------

interface FormValues {
  kind: PackageKind;
  name: string;
  description: string;
  category: string;
  originalPrice: number;
  price: number;
  validityMonths: number;
  servicesCount: number;
}

function RecordFormModal({
  record,
  defaultKind,
  onClose,
  onSave,
}: {
  record: PackageRecord | null;
  defaultKind: PackageKind;
  onClose: () => void;
  onSave: (values: FormValues) => void;
}) {
  const [kind, setKind] = useState<PackageKind>(record?.kind ?? defaultKind);
  const [name, setName] = useState(record?.name ?? "");
  const [description, setDescription] = useState(record?.description ?? "");
  const [category, setCategory] = useState(record?.category ?? "Hair");
  const [originalPrice, setOriginalPrice] = useState(String(record?.originalPrice ?? ""));
  const [price, setPrice] = useState(String(record?.price ?? ""));
  const [validityMonths, setValidityMonths] = useState(String(record?.validityMonths ?? 1));
  const [servicesCount, setServicesCount] = useState(String(record?.servicesCount ?? 1));
  const [error, setError] = useState<string | null>(null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const original = Number(originalPrice);
    const sale = Number(price);
    if (!Number.isFinite(original) || original <= 0) { setError("Enter an original price."); return; }
    if (!Number.isFinite(sale) || sale <= 0) { setError("Enter a sale price."); return; }
    if (sale > original) { setError("Sale price cannot exceed the original price."); return; }
    const months = Math.max(1, Number(validityMonths) || 1);
    const services = Math.max(1, Number(servicesCount) || 1);
    setError(null);
    onSave({
      kind,
      name: name.trim(),
      description: description.trim(),
      category,
      originalPrice: original,
      price: sale,
      validityMonths: months,
      servicesCount: services,
    });
  }

  const previewOff = Number(price) > 0 && Number(originalPrice) > Number(price)
    ? discountOf(Number(price), Number(originalPrice))
    : null;

  return (
    <div className="pk-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form
        className="pk-modal pk-form-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pk-form-title"
        onSubmit={submit}
      >
        <header className="pk-modal-head">
          <h2 id="pk-form-title">{record ? "Edit details" : "Create Package / Offer"}</h2>
          <button type="button" aria-label="Close" onClick={onClose}><X aria-hidden="true" /></button>
        </header>
        <div className="pk-modal-body pk-form">
          {!record && (
            <label>
              Type
              <select value={kind} onChange={(e) => setKind(e.target.value as PackageKind)}>
                <option value="package">Package</option>
                <option value="offer">Offer</option>
              </select>
            </label>
          )}
          <label>
            Name
            <input required maxLength={85} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Hair Care Package" />
          </label>
          <label>
            Description
            <input required maxLength={160} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Haircut + Hair Spa + Styling (3 Sessions)" />
          </label>
          <label>
            Category
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <div className="pk-form-grid">
            <label>
              Original price (₹)
              <input required type="number" min="1" max="999999" value={originalPrice} onChange={(e) => setOriginalPrice(e.target.value)} />
            </label>
            <label>
              Sale price (₹)
              <input required type="number" min="1" max="999999" value={price} onChange={(e) => setPrice(e.target.value)} />
            </label>
            <label>
              Validity (months)
              <input required type="number" min="1" max="999" value={validityMonths} onChange={(e) => setValidityMonths(e.target.value)} />
            </label>
            <label>
              Services
              <input required type="number" min="1" max="999" value={servicesCount} onChange={(e) => setServicesCount(e.target.value)} />
            </label>
          </div>
          {previewOff !== null && <p className="pk-form-off">{previewOff}% OFF</p>}
          {error && <p className="pk-form-error" role="alert">{error}</p>}
          <button type="submit" className="pk-primary">{record ? "Save Changes" : "Create"}</button>
        </div>
      </form>
    </div>
  );
}

export default PackagesPage;