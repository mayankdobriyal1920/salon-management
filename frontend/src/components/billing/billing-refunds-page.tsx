"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
  Download,
  Eye,
  Filter,
  MoreHorizontal,
  Plus,
  Receipt,
  RefreshCcw,
  RotateCcw,
  Search,
  Tag,
  TrendingUp,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { BillingPageHeader, BillingSubNav } from "./billing-subnav";
import "../../styles/billing-invoices.css";

interface RefundAdjustment {
  id: number;
  refNo: string;
  date: string;
  time: string;
  invoiceNo: string;
  customer: string;
  type: "Refund" | "Adjustment";
  reason: string;
  amount: number;
  processedBy: string;
  status: "Pending" | "Completed";
  branch: string;
  source: string;
}

const TYPE_LABELS: Array<{ label: string; icon: LucideIcon }> = [
  { label: "All", icon: Receipt },
  { label: "Refunds", icon: RotateCcw },
  { label: "Adjustments", icon: Tag },
];

const REASONS = [
  "Service not availed",
  "Price correction",
  "Customer cancellation",
  "Discount applied (10%)",
  "Product return",
  "Service not added",
  "Duplicate billing",
  "Membership credit applied",
];

const STAFF = ["Aman Verma", "Neha Sharma", "Raj Mehta"];
const BRANCHES = ["Main Branch, Pune", "Baner, Pune"];
const ROWS_OPTIONS = [10, 25, 50, 100];

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function buildRefundsAdjustments(): RefundAdjustment[] {
  const records: RefundAdjustment[] = [
    { id: 1, refNo: "RF-1026", date: "15 Dec 2026", time: "04:28 PM", invoiceNo: "INV-10548", customer: "Megha Desai", type: "Refund", reason: "Service not availed", amount: 4776, processedBy: "Aman Verma", status: "Completed", branch: "Main Branch, Pune", source: "Reference" },
    { id: 2, refNo: "ADJ-1018", date: "15 Dec 2026", time: "03:50 PM", invoiceNo: "INV-10547", customer: "Rohan Mehta", type: "Adjustment", reason: "Price correction", amount: -500, processedBy: "Neha Sharma", status: "Completed", branch: "Main Branch, Pune", source: "Reference" },
    { id: 3, refNo: "RF-1025", date: "15 Dec 2026", time: "02:35 PM", invoiceNo: "INV-10546", customer: "Anjali Gupta", type: "Refund", reason: "Customer cancellation", amount: 2949, processedBy: "Raj Mehta", status: "Completed", branch: "Main Branch, Pune", source: "Reference" },
    { id: 4, refNo: "ADJ-1017", date: "14 Dec 2026", time: "06:10 PM", invoiceNo: "INV-10544", customer: "Karan Verma", type: "Adjustment", reason: "Discount applied (10%)", amount: -319, processedBy: "Aman Verma", status: "Completed", branch: "Main Branch, Pune", source: "Reference" },
    { id: 5, refNo: "RF-1024", date: "14 Dec 2026", time: "05:25 PM", invoiceNo: "INV-10543", customer: "Pooja Singh", type: "Refund", reason: "Product return", amount: 1060, processedBy: "Neha Sharma", status: "Completed", branch: "Main Branch, Pune", source: "Reference" },
    { id: 6, refNo: "ADJ-1016", date: "14 Dec 2026", time: "04:18 PM", invoiceNo: "INV-10542", customer: "Vikram Joshi", type: "Adjustment", reason: "Service not added", amount: -1000, processedBy: "Raj Mehta", status: "Completed", branch: "Baner, Pune", source: "Reference" },
    { id: 7, refNo: "RF-1023", date: "13 Dec 2026", time: "07:12 PM", invoiceNo: "INV-10540", customer: "Riya Patel", type: "Refund", reason: "Duplicate billing", amount: 5000, processedBy: "Aman Verma", status: "Pending", branch: "Main Branch, Pune", source: "Reference" },
    { id: 8, refNo: "ADJ-1015", date: "13 Dec 2026", time: "05:40 PM", invoiceNo: "INV-10539", customer: "Arjun Kapoor", type: "Adjustment", reason: "Membership credit applied", amount: -750, processedBy: "Neha Sharma", status: "Completed", branch: "Main Branch, Pune", source: "Reference" },
  ];

  // Add supplementary demo records
  const supplementaryAmounts = {
    Refund: [499, 799, 599, 1200, 300, 450, 799, 899, 650, 750, 800, 870],
    Adjustment: [-1000, -1200, -800, -500, -1500, -1181],
  };

  supplementaryAmounts.Refund.forEach((amt, i) => {
    const day = 12 - i;
    const idx = records.length + 1;
    records.push({
      id: idx,
      refNo: `RF-${String(1022 - i).padStart(4, "0")}`,
      date: `${String(day).padStart(2, "0")} Dec 2026`,
      time: "04:30 PM",
      invoiceNo: `INV-${10538 - i * 2}`,
      customer: ["Megha Desai", "Rohan Mehta", "Anjali Gupta", "Karan Verma", "Pooja Singh", "Vikram Joshi", "Riya Patel", "Arjun Kapoor"][(i * 3) % 8],
      type: "Refund",
      reason: REASONS[(i % 4) * 2],
      amount: amt,
      processedBy: STAFF[(i + 0) % 3],
      status: i === 4 ? "Pending" : "Completed",
      branch: BRANCHES[i % 3 === 0 ? 1 : 0],
      source: "Sample",
    });
  });

  supplementaryAmounts.Adjustment.forEach((amt, i) => {
    const day = 12 - i;
    const idx = records.length + 1;
    records.push({
      id: idx,
      refNo: `ADJ-${String(1014 - i).padStart(4, "0")}`,
      date: `${String(day).padStart(2, "0")} Dec 2026`,
      time: "11:45 AM",
      invoiceNo: `INV-${10538 - i * 2 - 1}`,
      customer: ["Megha Desai", "Rohan Mehta", "Anjali Gupta", "Karan Verma", "Pooja Singh", "Vikram Joshi", "Riya Patel", "Arjun Kapoor"][(i * 3 + 1) % 8],
      type: "Adjustment",
      reason: REASONS[(i % 4) * 2 + 1],
      amount: amt,
      processedBy: STAFF[(i + 1) % 3],
      status: i === 4 ? "Pending" : "Completed",
      branch: BRANCHES[i % 3 === 0 ? 1 : 0],
      source: "Sample",
    });
  });

  return records;
}

function RefundAdjustmentRow({
  rec,
  checked,
  onCheckChange,
  menuFor,
  setMenuFor,
  showToast,
}: {
  rec: RefundAdjustment;
  checked: boolean;
  onCheckChange: (checked: boolean) => void;
  menuFor: number | null;
  setMenuFor: (id: number | null) => void;
  showToast: (message: string) => void;
}) {
  const isOpen = menuFor === rec.id;
  const menuContent = (
    <div className="inv-row-menu" role="menu">
      <button role="menuitem" onClick={() => { setMenuFor(null); showToast(`View ${rec.refNo}`); }}>View Details</button>
      <button role="menuitem" onClick={() => { setMenuFor(null); showToast(`Export ${rec.refNo}`); }}>Export CSV</button>
      <button role="menuitem" onClick={() => { setMenuFor(null); showToast(`Mark ${rec.refNo} as ${rec.status === "Pending" ? "Completed" : "Pending"}`); }}>
        Mark as {rec.status === "Pending" ? "Completed" : "Pending"}
      </button>
    </div>
  );

  return (
    <tr>
      <td className="inv-check">
        <input
          type="checkbox"
          checked={checked}
          onChange={() => onCheckChange(!checked)}
          aria-label={`Select ${rec.refNo}`}
        />
      </td>
      <td>
        <button className="inv-sort" onClick={() => showToast(`View ${rec.refNo}`)}>{rec.refNo}</button>
      </td>
      <td>
        {rec.date}<br />
        <span style={{ color: "var(--muted)" }}>{rec.time}</span>
      </td>
      <td>
        <button className="inv-sort" onClick={() => showToast(`View ${rec.invoiceNo}`)}>{rec.invoiceNo}</button>
      </td>
      <td>{rec.customer}</td>
      <td>
        <span className={`inv-status ${rec.type === "Refund" ? "s1" : "s3"}`}>{rec.type}</span>
      </td>
      <td title={rec.reason}>{rec.reason}</td>
      <td className={rec.amount < 0 ? "text-green-700" : ""}>{money(rec.amount)}</td>
      <td>{rec.processedBy}</td>
      <td>
        <span className={`inv-status ${rec.status === "Pending" ? "s2" : "s1"}`}>
          {rec.status === "Pending" ? <Clock aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}
          {rec.status}
        </span>
      </td>
      <td>
        <div className="inv-actions">
          <button aria-label={`View ${rec.refNo}`} onClick={() => showToast(`View ${rec.refNo}`)}>
            <Eye aria-hidden="true" />
          </button>
          <div className={`inv-menu-wrap ${menuFor === rec.id ? "open" : ""}`}>
            <button
              aria-label={`Actions for ${rec.refNo}`}
              aria-expanded={menuFor === rec.id}
              onClick={() => setMenuFor(menuFor === rec.id ? null : rec.id)}
            >
              <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="1" />
                <circle cx="12" cy="5" r="1" />
                <circle cx="12" cy="19" r="1" />
              </svg>
            </button>
            {menuFor === rec.id ? menuContent : null}
          </div>
        </div>
        </td>
      </tr>
    );
  }

export default function BillingRefundsPage() {
  const [records, setRecords] = useState<RefundAdjustment[]>(buildRefundsAdjustments);
  const [typeFilter, setTypeFilter] = useState(0); // 0=All, 1=Refunds, 2=Adjustments
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState(""); // "", "Pending", "Completed"
  const [staffFilter, setStaffFilter] = useState("");
  const [reasonFilter, setReasonFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [dateRange, setDateRange] = useState({ start: 1, end: 15 });
  const [sortField, setSortField] = useState<"refNo" | "date" | "amount" | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem("salondesk-refunds-v1");
        if (stored) setRecords(JSON.parse(stored));
      } catch { /* fall back to sample data */ }
    });
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = records.filter((rec) => {
      if (typeFilter === 1 && rec.type !== "Refund") return false;
      if (typeFilter === 2 && rec.type !== "Adjustment") return false;
      if (statusFilter && rec.status !== statusFilter) return false;
      if (staffFilter && rec.processedBy !== staffFilter) return false;
      if (reasonFilter && rec.reason !== reasonFilter) return false;
      if (branchFilter && rec.branch !== branchFilter) return false;
      if (q && ![rec.refNo, rec.invoiceNo, rec.customer, rec.processedBy, rec.reason, rec.type, rec.status, rec.branch].some(v => v.toLowerCase().includes(q))) return false;
      return true;
    });
    if (!sortField) return list;
    return [...list].sort((a, b) => {
      const av = sortField === "refNo" ? a.refNo : sortField === "date" ? a.date : a.amount;
      const bv = sortField === "refNo" ? b.refNo : sortField === "date" ? b.date : b.amount;
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [records, typeFilter, query, statusFilter, staffFilter, reasonFilter, branchFilter, sortField, sortAsc]);

  const refunds = records.filter(r => r.type === "Refund").reduce((sum, r) => sum + Math.abs(r.amount), 0);
  const adjustments = records.filter(r => r.type === "Adjustment").reduce((sum, r) => sum + Math.abs(r.amount), 0);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const allChecked = paged.length > 0 && paged.every((rec) => checked.has(rec.id));

  function toggleSort(field: "refNo" | "date" | "amount") {
    if (sortField === field) setSortAsc(!sortAsc);
    else { setSortField(field); setSortAsc(true); }
  }

  function exportCSV() {
    const csv = [
      ["Ref./Adj. No.", "Date", "Time", "Invoice No.", "Customer", "Type", "Reason", "Amount (₹)", "Processed By", "Status", "Branch", "Source"],
      ...filtered.map((rec) => [
        rec.refNo, rec.date, rec.time, rec.invoiceNo, rec.customer, rec.type, rec.reason,
        rec.amount, rec.processedBy, rec.status, rec.branch, rec.source
      ].join(","))
    ].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = "salondesk-refunds-adjustments.csv"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Refunds & Adjustments exported to CSV.");
  }

  function handleNewRefundAdjustment() {
    showToast("New Refund / Adjustment form not implemented in demo.");
  }

  return (
    <div className="invoices-page">
      <BillingPageHeader
        title="Refunds & Adjustments"
        subtitle="Manage refunds, price adjustments and billing corrections."
        actions={[
          { label: "Export", icon: <Download />, onClick: exportCSV },
          { label: "New Refund / Adjustment", icon: <Plus />, primary: true, onClick: handleNewRefundAdjustment },
        ]}
      />

      <div className="inv-metrics">
        {[
          { label: "Total Refunds", value: money(refunds), tone: "violet", icon: RotateCcw },
          { label: "Total Adjustments", value: money(adjustments), tone: "green", icon: Tag },
          { label: "Total Amount (Refunds + Adjustments)", value: money(refunds + adjustments), tone: "green", icon: Wallet },
          { label: "Transactions", value: records.length.toString(), tone: "violet", icon: Receipt },
        ].map((item, index) => (
          <div key={item.label} className={`inv-metric ${item.tone}`}>
            <span className="inv-metric-icon"><item.icon aria-hidden="true" /></span>
            <span className="inv-metric-label">{item.label}<strong>{item.value}</strong></span>
          </div>
        ))}
      </div>

      <div className="inv-toolbar" style={{ gap: "0.5em", flexWrap: "wrap" }}>
        <div className="inv-toolbar-tabs" style={{ display: "flex", gap: "0.375em", flexWrap: "wrap" }}>
          {TYPE_LABELS.map((item, index) => (
            <button
              key={item.label}
              type="button"
              className={`inv-tab ${typeFilter === index ? "active" : ""}`}
              onClick={() => { setTypeFilter(index); setPage(1); }}
              aria-pressed={typeFilter === index}
            >
              <item.icon aria-hidden="true" /> {item.label}
              {index > 0 && (
                <span className="inv-tab-count">
                  {records.filter(r => r.type === (index === 1 ? "Refund" : "Adjustment")).length}
                </span>
              )}
            </button>
          ))}
          {typeFilter > 0 && (
            <button
              type="button"
              className="inv-tab clear"
              onClick={() => { setTypeFilter(0); setPage(1); }}
            >
              <X aria-hidden="true" /> All records
            </button>
          )}
        </div>

        <label className="inv-search" style={{ width: "18em" }}>
          <Search aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setPage(1); }}
            placeholder="Search by ref no., invoice no., customer..."
            aria-label="Search refunds & adjustments"
          />
        </label>

        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} aria-label="Filter by status">
          <option value="">All Status</option>
          <option value="Pending">Pending</option>
          <option value="Completed">Completed</option>
        </select>

        <select value={staffFilter} onChange={(e) => { setStaffFilter(e.target.value); setPage(1); }} aria-label="Filter by staff">
          <option value="">All Staff</option>
          {STAFF.map(s => <option key={s} value={s}>{s}</option>)}
        </select>

        <select value={reasonFilter} onChange={(e) => { setReasonFilter(e.target.value); setPage(1); }} aria-label="Filter by reason">
          <option value="">All Reasons</option>
          {REASONS.map(r => <option key={r} value={r}>{r}</option>)}
        </select>

        <select value={branchFilter} onChange={(e) => { setBranchFilter(e.target.value); setPage(1); }} aria-label="Filter by branch">
          <option value="">All Branches</option>
          {BRANCHES.map(b => <option key={b} value={b}>{b}</option>)}
        </select>

        <button
          type="button"
          className="inv-date-btn"
          onClick={() => setShowDatePicker(!showDatePicker)}
        >
          <CalendarDays aria-hidden="true" />
          <span>{String(dateRange.start).padStart(2, "0")} Dec – {String(dateRange.end).padStart(2, "0")} Dec</span>
          <ChevronDown aria-hidden="true" />
        </button>

        {showDatePicker && (
          <div className="inv-date-popover">
            <label>
              From
              <input type="date" min="2026-12-01" max="2026-12-31"
                value={`2026-12-${String(dateRange.start).padStart(2, "0")}`}
                onChange={(e) => {
                  const d = new Date(e.target.value).getDate();
                  setDateRange(prev => ({ ...prev, start: d, end: Math.max(d, prev.end) }));
                }}
              />
            </label>
            <label>
              To
              <input type="date" min="2026-12-01" max="2026-12-31"
                value={`2026-12-${String(dateRange.end).padStart(2, "0")}`}
                onChange={(e) => {
                  const d = new Date(e.target.value).getDate();
                  setDateRange(prev => ({ ...prev, end: d, start: Math.min(d, prev.start) }));
                }}
              />
            </label>
            <button type="button" onClick={() => setShowDatePicker(false)}>Apply</button>
          </div>
        )}
      </div>

      <div className="inv-table-wrap">
        <table className="inv-table">
          <thead>
            <tr>
              <th className="inv-check">
                <input type="checkbox" checked={allChecked} onChange={(e) => setChecked(e.target.checked ? new Set(paged.map((rec) => rec.id)) : new Set())} aria-label="Select page" />
              </th>
              <th><button type="button" className="inv-sort" onClick={() => toggleSort("refNo")}>Ref./Adj. No. <ArrowUpDown aria-hidden="true" /></button></th>
              <th><button type="button" className="inv-sort" onClick={() => toggleSort("date")}>Date & Time <ArrowUpDown aria-hidden="true" /></button></th>
              <th>Invoice No.</th>
              <th>Customer</th>
              <th>Type</th>
              <th>Reason</th>
              <th><button type="button" className="inv-sort" onClick={() => toggleSort("amount")}>Amount (₹) <ArrowUpDown aria-hidden="true" /></button></th>
              <th>Processed By</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paged.map((rec) => (
              <RefundAdjustmentRow
                key={rec.id}
                rec={rec}
                checked={checked.has(rec.id)}
                onCheckChange={(checked) => setChecked((prev) => {
                  const next = new Set(prev);
                  if (checked) next.delete(rec.id);
                  else next.add(rec.id);
                  return next;
                })}
                menuFor={menuFor}
                setMenuFor={setMenuFor}
                showToast={showToast}
              />
            ))}
          </tbody>
        </table>
      </div>

      <footer className="inv-footer">
        <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} records{checked.size > 0 ? ` · ${checked.size} selected` : ""}</span>
        <div className="inv-pager">
          <button type="button" aria-label="Previous" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).slice(0, 5).map((n) => <button key={n} type="button" className={n === currentPage ? "active" : ""} onClick={() => setPage(n)}>{n}</button>)}
          <button type="button" aria-label="Next" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
        </div>
        <label>Rows per page: <select value={rowsPerPage} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }}>{ROWS_OPTIONS.map((n) => <option key={n}>{n}</option>)}</select></label>
      </footer>

      {toast && <div className="inv-toast" role="status">{toast}</div>}
    </div>
  );
}