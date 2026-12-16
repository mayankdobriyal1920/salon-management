"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  ArrowDownUp,
  BarChart2,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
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
  Target,
  TrendingUp,
  TrendingDown,
  Users,
  X,
  Zap,
  PieChart,
  Activity,
  Send,
  Layers,
  Filter as FilterIcon,
  Send as SendIcon,
  Tag as TagIcon,
  Layers as LayersIcon,
  Plus as PlusIcon,
  Download as DownloadIcon,
  Filter as FilterIcon2,
  FileText,
  Upload,
  Trash2,
  Copy,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Settings,
  List,
  Grid,
  ChevronRight as ChevronRightIcon,
  ChevronLeft as ChevronLeftIcon,
} from "lucide-react";
import { CustomersPageHeader, CustomersSubNav } from "./customers-page-header";
import "../../styles/customers.css";
import "../../styles/customers-header.css";
import "../../styles/customers-segments.css";

// ---------------------------------------------------------------------------
// Types & sample data
// ---------------------------------------------------------------------------

type SegmentType = "All" | "New" | "Active" | "At Risk" | "Lost" | "VIP" | "Churned" | "Engagement" | "Custom" | "Demographic" | "Product" | "Lifecycle";
type SegmentStatus = "Active" | "Inactive" | "Draft";

interface CustomerSegment {
  id: number;
  name: string;
  type: SegmentType;
  description: string;
  customerCount: number;
  totalSpend: number;
  avgSpend: number;
  avgVisits: number;
  retentionRate: number;
  status: SegmentStatus;
  criteria: string;
  color: string;
  icon: string;
  createdAt: string;
  updatedAt: string;
}

type EditorMode = "New Segment" | "Edit Segment";

interface EditorState {
  mode: EditorMode;
  id: number | null;
  name: string;
  type: SegmentType;
  description: string;
  color: string;
  status: SegmentStatus;
  criteria: string;
}

const STORAGE_KEY = "salondesk-customer-segments-v1";
const ROWS_OPTIONS = [10, 25, 50];

const SEGMENT_COLORS = [
  "#7652BE", // purple
  "#16A34A", // green
  "#F59E0B", // amber
  "#EF4444", // red
  "#8B5CF6", // violet
  "#06B6D4", // cyan
  "#EC4899", // pink
  "#F97316", // orange
];

const SEGMENT_ICONS = [
  "users",
  "user-plus",
  "heart",
  "alert-triangle",
  "user-x",
  "crown",
  "user-minus",
  "zap",
  "target",
  "settings",
  "package",
  "refresh-cw",
];

const INITIAL_SEGMENTS_DATA: Array<[
  string, SegmentType, string, number, number, number, number, number, SegmentStatus, string
]> = [
  ["New Customers", "New", "Customers who joined in the last 30 days", 45, 185000, 4111, 2.1, 68, "Active", "joined_at >= NOW() - 30 days AND total_visits <= 3"],
  ["Active Regulars", "Active", "Customers visiting at least once a month", 128, 2450000, 19140, 12.5, 89, "Active", "total_visits >= 5 AND last_visit >= NOW() - 60 days"],
  ["VIP Clients", "VIP", "High-value customers with 10+ visits and ₹50k+ spend", 23, 3850000, 167391, 28.7, 95, "Active", "total_visits >= 10 AND total_spend >= 50000"],
  ["At Risk", "At Risk", "Previously active customers who haven't visited in 60-90 days", 38, 720000, 18947, 8.2, 34, "Active", "last_visit <= NOW() - 60 days AND last_visit >= NOW() - 90 days AND total_visits >= 3"],
  ["Churned Customers", "Lost", "Customers who haven't visited in 90+ days", 67, 1240000, 18507, 5.3, 12, "Active", "last_visit <= NOW() - 90 days AND total_visits >= 2"],
  ["High Frequency", "Active", "Customers visiting weekly or more", 31, 1890000, 60968, 18.4, 92, "Active", "avg_visit_gap <= 7 days AND total_visits >= 8"],
  ["Service Specific - Hair", "Active", "Customers primarily booking hair services", 89, 2100000, 23595, 9.8, 78, "Active", "preferred_category = 'Hair'"],
  ["Service Specific - Spa", "Active", "Customers primarily booking spa/wellness services", 42, 980000, 23333, 7.2, 71, "Active", "preferred_category = 'Spa'"],
  ["Birthday Month", "New", "Customers with birthday in current month", 18, 340000, 18889, 3.5, 55, "Draft", "birthday_month = CURRENT_MONTH"],
  ["Inactive VIPs", "At Risk", "Previously VIP customers who haven't visited in 60+ days", 7, 420000, 60000, 12.0, 40, "Active", "was_vip = true AND last_visit <= NOW() - 60 days"],
];

const INITIAL_SEGMENTS: CustomerSegment[] = INITIAL_SEGMENTS_DATA.map((row, index) => {
  const [name, type, description, customerCount, totalSpend, avgSpend, avgVisits, retentionRate, status, criteria] = row;
  return {
    id: index + 1,
    name,
    type,
    description,
    customerCount,
    totalSpend,
    avgSpend,
    avgVisits,
    retentionRate,
    status,
    criteria,
    color: SEGMENT_COLORS[index % SEGMENT_COLORS.length],
    icon: SEGMENT_ICONS[index % SEGMENT_ICONS.length],
    createdAt: "2026-01-15",
    updatedAt: "2026-12-10",
  };
});

interface EditorState {
  mode: "New Segment" | "Edit Segment";
  id: number | null;
  name: string;
  type: SegmentType;
  description: string;
  color: string;
  status: SegmentStatus;
  criteria: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatCurrency(amount: number): string {
  return "₹" + amount.toLocaleString("en-IN");
}

function formatNumber(num: number): string {
  return num.toLocaleString("en-IN");
}

function persist(next: CustomerSegment[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // storage unavailable
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function CustomersSegmentsPage() {
  const [segments, setSegments] = useState<CustomerSegment[]>(INITIAL_SEGMENTS);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<SegmentType>("All");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState<Set<number>>(new Set());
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
        if (stored && active) setSegments(JSON.parse(stored) as CustomerSegment[]);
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

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return segments.filter(s =>
      (typeFilter === "All" || s.type === typeFilter) &&
      (statusFilter === "All Status" || s.status === statusFilter) &&
      (!q || [s.name, s.description, s.criteria].join(" ").toLowerCase().includes(q))
    );
  }, [segments, query, typeFilter, statusFilter]);

  const totalCustomers = useMemo(() => segments.reduce((sum, s) => sum + s.customerCount, 0), [segments]);
  const totalRevenue = useMemo(() => segments.reduce((sum, s) => sum + s.totalSpend, 0), [segments]);
  const activeSegments = useMemo(() => segments.filter(s => s.status === "Active").length, [segments]);
  const draftSegments = useMemo(() => segments.filter(s => s.status === "Draft").length, [segments]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const pagedSegments = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  function selectSegment(id: number) {
    setSelected(id);
    if (window.innerWidth < 920) {
      detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function openEditor(mode: "New Segment" | "Edit Segment", segment: CustomerSegment | null = null) {
    setEditor({
      mode,
      id: segment?.id ?? null,
      name: segment?.name ?? "",
      type: segment?.type ?? "New",
      description: segment?.description ?? "",
      color: segment?.color ?? SEGMENT_COLORS[0],
      status: segment?.status ?? "Draft",
      criteria: segment?.criteria ?? "",
    });
    setMenuFor(null);
  }

  function saveEditor(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const form = new FormData(event.currentTarget);
    const entry: CustomerSegment = {
      id: editor.id ?? Math.max(0, ...segments.map(s => s.id)) + 1,
      name: String(form.get("name") ?? ""),
      type: String(form.get("type") ?? "New") as SegmentType,
      description: String(form.get("description") ?? ""),
      color: String(form.get("color") ?? SEGMENT_COLORS[0]),
      status: String(form.get("status") ?? "Draft") as SegmentStatus,
      criteria: String(form.get("criteria") ?? ""),
      customerCount: 0,
      totalSpend: 0,
      avgSpend: 0,
      avgVisits: 0,
      retentionRate: 0,
      createdAt: new Date().toISOString().split("T")[0],
      updatedAt: new Date().toISOString().split("T")[0],
      icon: "users",
    };
    const previous = segments.find(s => s.id === editor.id);
    const next = previous
      ? segments.map(s => s.id === entry.id ? entry : s)
      : [...segments, entry];
    setSegments(next);
    persist(next);
    setSelected(entry.id);
    setEditor(null);
    showToast("Segment saved in this browser.");
  }

  function handleRowAction(action: string, segment: CustomerSegment) {
    setSelected(segment.id);
    setMenuFor(null);
    if (action === "edit") openEditor("Edit Segment", segment);
    if (action === "view") selectSegment(segment.id);
    if (action === "duplicate") {
      const newSegment: CustomerSegment = {
        ...segment,
        id: Math.max(0, ...segments.map(s => s.id)) + 1,
        name: segment.name + " (Copy)",
        status: "Draft" as SegmentStatus,
        createdAt: new Date().toISOString().split("T")[0],
        updatedAt: new Date().toISOString().split("T")[0],
      };
      setSegments([...segments, newSegment]);
      persist([...segments, newSegment]);
      showToast("Segment duplicated.");
    }
    if (action === "delete") {
      if (!window.confirm(`Delete segment "${segment.name}"?`)) return;
      const next = segments.filter(s => s.id !== segment.id);
      setSegments(next);
      persist(next);
      showToast("Segment deleted.");
    }
  }

  function exportCsv() {
    const quote = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
    const csv = [
      ["Name", "Type", "Description", "Customers", "Total Spend", "Avg Spend", "Avg Visits", "Retention %", "Status", "Criteria"],
      ...filtered.map(s => [s.name, s.type, s.description, s.customerCount, s.totalSpend, s.avgSpend, s.avgVisits, s.retentionRate, s.status, s.criteria]),
    ].map(r => r.map(quote).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = `salondesk-segments-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Segments exported to CSV.");
  }

  const allChecked = pagedSegments.length > 0 && pagedSegments.every(s => checked.has(s.id));

  function toggleAll() {
    setChecked(prev => {
      const next = new Set(prev);
      if (allChecked) pagedSegments.forEach(s => next.delete(s.id));
      else pagedSegments.forEach(s => next.add(s.id));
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
    const s = segments.find(seg => seg.id === selected);
    if (!s) {
      return <div className="segments-empty">Select a segment to view details.</div>;
    }
    return (
      <>
        <div className="segment-detail-header">
          <div className="segment-icon-wrapper" style={{ backgroundColor: s.color }}>
            <Users className="size-8" aria-hidden="true" />
          </div>
          <div className="segment-heading-text">
            <h3>{s.name}</h3>
            <div className="segment-meta">
              <span className={`segment-type-badge ${s.type.toLowerCase().replace(" ", "-")}`}>{s.type}</span>
              <span className={`status-badge ${s.status.toLowerCase()}`}>{s.status}</span>
            </div>
          </div>
        </div>

        <p className="segment-description">{s.description}</p>

        <div className="segment-stats-grid">
          <div className="stat-card">
            <div className="stat-icon-wrapper"><Users className="size-6" /></div>
            <div className="stat-label">Customers</div>
            <div className="stat-value">{formatNumber(s.customerCount)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-wrapper"><IndianRupee className="size-6" /></div>
            <div className="stat-label">Total Spend</div>
            <div className="stat-value">{formatCurrency(s.totalSpend)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-wrapper"><IndianRupee className="size-6" /></div>
            <div className="stat-label">Avg Spend</div>
            <div className="stat-value">{formatCurrency(s.avgSpend)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-wrapper"><Activity className="size-6" /></div>
            <div className="stat-label">Avg Visits</div>
            <div className="stat-value">{s.avgVisits.toFixed(1)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-wrapper"><Target className="size-6" /></div>
            <div className="stat-label">Retention</div>
            <div className="stat-value">{s.retentionRate}%</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-wrapper"><Shield className="size-6" /></div>
            <div className="stat-label">Status</div>
            <div className="stat-value"><span className={`status-badge ${s.status.toLowerCase()}`}>{s.status}</span></div>
          </div>
        </div>

        <div className="detail-section criteria-card">
          <div className="section-header">
            <h3 className="section-title"><Filter className="size-5" /> Criteria</h3>
            <button className="btn-secondary" onClick={() => openEditor("Edit Segment", s)}><Pencil className="size-4" /> Edit Rules</button>
          </div>
          <pre className="criteria-code">{s.criteria || "No criteria defined"}</pre>
        </div>

        <div className="detail-section members-card">
          <div className="section-header">
            <h3 className="section-title"><Users className="size-5" /> Top Members</h3>
            <button className="btn-text">View all {s.customerCount} members</button>
          </div>
          <div className="member-previews">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="member-preview">
                <div className="member-avatar">U</div>
                <strong>Customer {i + 1}</strong>
              </div>
            ))}
          </div>
        </div>

        <div className="quick-actions-section">
          <h3 className="section-title"><Zap className="size-5" /> Quick Actions</h3>
          <div className="quick-buttons-grid">
            <button className="btn-primary" onClick={() => setInfo({ title: "Send Campaign", text: `Send campaign to ${s.name} segment.` })}>
              <Send className="size-4" /> Send Campaign
            </button>
            <button className="btn-secondary" onClick={() => setInfo({ title: "Create Offer", text: `Create offer for ${s.name} segment.` })}>
              <Tag className="size-4" /> Create Offer
            </button>
            <button className="btn-secondary" onClick={() => setInfo({ title: "Add to Package", text: `Add ${s.name} to package.` })}>
              <Layers className="size-4" /> Add to Package
            </button>
          </div>
        </div>
      </>
    );
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="segments-page">
      <CustomersPageHeader
        title="Customer Segments"
        subtitle="Analyze and manage customer segments for targeted marketing."
        onNewCustomer={() => openEditor("New Segment")}
        onExport={exportCsv}
        onSearchChange={setQuery}
        searchQuery={query}
        onStatusFilterChange={setStatusFilter}
        statusFilter={statusFilter}
        onGenderFilterChange={() => {}}
        genderFilter=""
        onCityFilterChange={() => {}}
        cityFilter=""
        cities={[]}
        onSourceFilterChange={() => {}}
        sourceFilter=""
      />

      <div className="segments-workspace">
        {/* Stats Cards */}
        <div className="segments-stats-grid">
          <div className="stat-card">
            <div className="stat-icon-wrapper"><Users className="size-6" /></div>
            <div className="stat-label">Total Customers</div>
            <div className="stat-value">{formatNumber(totalCustomers)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-wrapper"><IndianRupee className="size-6" /></div>
            <div className="stat-label">Total Revenue</div>
            <div className="stat-value">{formatCurrency(totalRevenue)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-wrapper"><Shield className="size-6" /></div>
            <div className="stat-label">Active Segments</div>
            <div className="stat-value">{activeSegments}</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-wrapper"><FileText className="size-6" /></div>
            <div className="stat-label">Draft Segments</div>
            <div className="stat-value">{draftSegments}</div>
          </div>
        </div>

        {/* Segments List */}
        <section className="segments-panel">
          <div className="segments-toolbar">
            <label className="segments-search">
              <Search className="size-4" aria-hidden="true" />
              <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search segments..." aria-label="Search segments" />
            </label>
            <div className="segments-filters">
              <select value={typeFilter} onChange={e => setTypeFilter(e.target.value as SegmentType)} aria-label="Segment type">
                <option value="All">All Types</option>
                {(["New", "Active", "At Risk", "Lost", "VIP", "Churned", "Engagement", "Custom", "Demographic", "Product", "Lifecycle"] as SegmentType[]).map(t => <option key={t} value={t}>{t}</option>)}
              </select>
              <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} aria-label="Status">
                <option value="All Status">All Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Draft">Draft</option>
              </select>
            </div>
          </div>

          <div className="segments-table-wrap">
            <table className="segments-table">
              <thead>
                <tr>
                  <th className="check-cell" style={{ width: "48px" }}><input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Select all segments" /></th>
                  <th>Segment</th>
                  <th style={{ width: "140px" }}>Type</th>
                  <th style={{ width: "100px", textAlign: "center" }}>Customers</th>
                  <th style={{ width: "140px" }}>Status</th>
                  <th style={{ width: "120px" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedSegments.map(s => (
                  <tr key={s.id} className={selected === s.id ? "selected" : ""} onClick={() => selectSegment(s.id)}>
                    <td className="check-cell"><input type="checkbox" checked={checked.has(s.id)} onChange={() => toggleOne(s.id)} onClick={e => e.stopPropagation()} /></td>
                    <td className="segment-cell">
                      <div className="segment-icon" style={{ backgroundColor: s.color }}>
                        <Users className="size-5" aria-hidden="true" />
                      </div>
                      <div className="segment-info">
                        <strong>{s.name}</strong>
                        <small>{s.description}</small>
                      </div>
                    </td>
                    <td><span className={`type-badge ${s.type.toLowerCase().replace(" ", "-")}`}>{s.type}</span></td>
                    <td style={{ textAlign: "center" }}><strong>{formatNumber(s.customerCount)}</strong></td>
                    <td><label className="status-switch"><input type="checkbox" checked={s.status === "Active"} onChange={e => { const isActive = e.target.checked; const next = segments.map(seg => seg.id === s.id ? { ...seg, status: isActive ? ("Active" as SegmentStatus) : ("Inactive" as SegmentStatus) } : seg); setSegments(next); persist(next); showToast(`Segment ${e.target.checked ? "activated" : "deactivated"}.`); }} onClick={e => e.stopPropagation()} /><span className="switch-slider"></span></label></td>
                    <td className="actions-cell" onClick={e => e.stopPropagation()}>
                      <button aria-label={`Edit ${s.name}`} onClick={() => openEditor("Edit Segment", s)} title="Edit"><Pencil className="size-4" /></button>
                      <button aria-label={`View ${s.name}`} onClick={() => selectSegment(s.id)} title="View"><Eye className="size-4" /></button>
                      <div className="row-menu-wrap">
                        <button aria-label="More actions" aria-expanded={menuFor === s.id} onClick={() => setMenuFor(menuFor === s.id ? null : s.id)}><MoreHorizontal className="size-4" /></button>
                        {menuFor === s.id && (
                          <div className="row-menu" role="menu">
                            <button role="menuitem" onClick={() => handleRowAction("view", s)}><Eye className="size-4" /> View details</button>
                            <button role="menuitem" onClick={() => handleRowAction("edit", s)}><Pencil className="size-4" /> Edit segment</button>
                            <button role="menuitem" onClick={() => handleRowAction("duplicate", s)}><Plus className="size-4" /> Duplicate</button>
                            <button role="menuitem" onClick={() => handleRowAction("delete", s)}><Trash2 className="size-4" /> Delete</button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pagedSegments.length === 0 && <div className="segments-empty">No segments found.</div>}
          </div>

          <div className="segments-pagination">
            <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} segments</span>
            <div className="page-buttons">
              <button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} aria-label="Previous page"><ChevronLeftIcon className="size-4" /></button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <button key={p} className={p === currentPage ? "active" : ""} onClick={() => setPage(p)}>{p}</button>
              ))}
              <button disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)} aria-label="Next page"><ChevronRightIcon className="size-4" /></button>
            </div>
            <select value={rowsPerPage} onChange={e => { setRowsPerPage(Number(e.target.value)); setPage(1); }} aria-label="Rows per page">
              {ROWS_OPTIONS.map(n => <option key={n} value={n}>{n} per page</option>)}
            </select>
          </div>
        </section>

        {/* Detail Panel */}
        <aside className="segments-detail" ref={detailRef}>
          <div className="segments-detail-header"><h2>Segment Details</h2><button onClick={() => setSelected(null)} aria-label="Close details"><X className="size-5" /></button></div>
          <div className="segments-detail-body">{renderDetail()}</div>
        </aside>
      </div>

      {/* Editor dialog */}
      {editor && (
        <div className="segments-dialog-backdrop" onClick={e => { if (e.target === e.currentTarget) setEditor(null); }}>
          <div className="segments-dialog" role="dialog" aria-modal="true" aria-labelledby="seg-editor-title">
            <button className="dialog-close" onClick={() => setEditor(null)} aria-label="Close"><X className="size-5" /></button>
            <h2 id="seg-editor-title">{editor.mode}</h2>
            <form className="segments-form" onSubmit={saveEditor}>
              <label>Name<input name="name" required placeholder="Segment name" defaultValue={editor.name} /></label>
              <label>Description<textarea name="description" rows={2} placeholder="Describe this segment" defaultValue={editor.description} /></label>
              <div className="form-grid">
                <label>Type<select name="type" defaultValue={editor.type}>{(["New", "Active", "At Risk", "Lost", "VIP", "Churned", "Engagement", "Custom", "Demographic", "Product", "Lifecycle"] as SegmentType[]).map(t => <option key={t} value={t}>{t}</option>)}</select></label>
                <label>Status<select name="status" defaultValue={editor.status}>{["Active", "Inactive", "Draft"].map(s => <option key={s} value={s}>{s}</option>)}</select></label>
              </div>
              <div className="form-grid">
                <label>Color<input name="color" type="color" defaultValue={editor.color} /></label>
              </div>
              <label>Criteria (SQL-like)<textarea name="criteria" rows={3} placeholder="e.g., total_visits >= 5 AND last_visit >= NOW() - 60 days" defaultValue={editor.criteria} /></label>
              <div className="form-actions"><button type="button" onClick={() => setEditor(null)}>Cancel</button><button type="submit" className="primary">Save Segment</button></div>
            </form>
          </div>
        </div>
      )}

      {/* Info dialog */}
      {info && (
        <div className="segments-dialog-backdrop" onClick={e => { if (e.target === e.currentTarget) setInfo(null); }}>
          <div className="segments-dialog" role="dialog" aria-modal="true">
            <button className="dialog-close" onClick={() => setInfo(null)}><X className="size-5" /></button>
            <h2>{info.title}</h2>
            <p>{info.text}</p>
            <div className="form-actions"><button className="primary" onClick={() => setInfo(null)}>Close</button></div>
          </div>
        </div>
      )}

      {toast && <div className="segments-toast">{toast}</div>}
    </div>
  );
}

export default CustomersSegmentsPage;