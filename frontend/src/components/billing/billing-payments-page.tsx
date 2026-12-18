"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleCheckBig,
  Clock,
  CreditCard,
  Download,
  Eye,
  MoreHorizontal,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  TrendingUp,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { BillingPageHeader, BillingSubNav } from "./billing-subnav";
import "../../styles/billing-invoices.css";

interface PaymentRecord {
  id: number;
  transactionId: string;
  date: string;
  time: string;
  invoiceNo: string;
  customer: string;
  amount: number;
  method: "Cash" | "Card" | "UPI" | "Wallet";
  type: "Payment" | "Refund" | "Adjustment";
  status: "Success" | "Pending" | "Refunded";
  branch: string;
  source: string;
}

const METHODS = ["Cash", "Card", "UPI", "Wallet"];
const STATUSES = ["Success", "Pending", "Refunded"];
const BRANCHES = ["Main Branch, Pune", "Baner, Pune"];
const CUSTOMERS = ["Megha Desai", "Rohan Mehta", "Anjali Gupta", "Karan Verma", "Pooja Singh", "Vikram Joshi", "Riya Patel", "Arjun Kapoor"];
const ROWS_OPTIONS = [10, 25, 50, 100];

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function buildPayments(): PaymentRecord[] {
  const records: PaymentRecord[] = [
    { id: 1, transactionId: "PAY-876543", date: "15 Dec 2026", time: "04:28 PM", invoiceNo: "INV-10548", customer: "Megha Desai", amount: 4776, method: "Card", type: "Payment", status: "Success", branch: "Main Branch, Pune", source: "Reference" },
    { id: 2, transactionId: "PAY-876542", date: "15 Dec 2026", time: "03:50 PM", invoiceNo: "INV-10547", customer: "Rohan Mehta", amount: 353, method: "UPI", type: "Payment", status: "Success", branch: "Main Branch, Pune", source: "Reference" },
    { id: 3, transactionId: "REF-004321", date: "15 Dec 2026", time: "02:35 PM", invoiceNo: "INV-10546", customer: "Anjali Gupta", amount: 2949, method: "Wallet", type: "Refund", status: "Refunded", branch: "Main Branch, Pune", source: "Reference" },
    { id: 4, transactionId: "PAY-876541", date: "14 Dec 2026", time: "06:10 PM", invoiceNo: "INV-10544", customer: "Karan Verma", amount: 3397, method: "Card", type: "Payment", status: "Success", branch: "Main Branch, Pune", source: "Reference" },
    { id: 5, transactionId: "ADJ-002176", date: "14 Dec 2026", time: "05:25 PM", invoiceNo: "INV-10543", customer: "Pooja Singh", amount: -319, method: "Card", type: "Adjustment", status: "Success", branch: "Main Branch, Pune", source: "Reference" },
    { id: 6, transactionId: "PAY-876540", date: "14 Dec 2026", time: "04:18 PM", invoiceNo: "INV-10542", customer: "Vikram Joshi", amount: 1593, method: "Cash", type: "Payment", status: "Success", branch: "Baner, Pune", source: "Reference" },
    { id: 7, transactionId: "REF-004320", date: "13 Dec 2026", time: "07:12 PM", invoiceNo: "INV-10540", customer: "Riya Patel", amount: 5000, method: "Card", type: "Refund", status: "Pending", branch: "Main Branch, Pune", source: "Reference" },
    { id: 8, transactionId: "PAY-876539", date: "13 Dec 2026", time: "05:40 PM", invoiceNo: "INV-10539", customer: "Arjun Kapoor", amount: 750, method: "UPI", type: "Payment", status: "Success", branch: "Main Branch, Pune", source: "Reference" },
  ];

  // Add 540 supplementary demo records for pagination
  let remain = 762300;
  let left = 520;
  let refNum = 4319;
  let payNum = 876538;

  for (let i = 0; i < 540; i++) {
    const pending = i % 50 === 8;
    const refund = i % 60 === 22;
    const h = 19 - Math.floor(i % 45 / 4);
    const day = 12 - Math.floor(i / 45);
    const amount = pending ? 999 : refund ? 399 : Math.round(remain / left) + ((i * 7) % 9 - 4) * Math.min(205, left - 1);

    if (!pending && !refund) {
      remain -= amount;
      left--;
    }

    const isRefund = refund;
    const type = isRefund ? "Refund" : "Payment";
    const transactionId = isRefund ? `REF-${String(refNum--).padStart(6, "0")}` : `PAY-${payNum--}`;
    const methodIdx = (i + day) % 4;
    const status: PaymentRecord["status"] = pending ? "Pending" : isRefund ? "Refunded" : "Success";
    const amountSigned = isRefund ? -Math.abs(amount) : amount;

    records.push({
      id: records.length + 1,
      transactionId,
      date: `${String(day).padStart(2, "0")} Dec 2026`,
      time: `${String(h % 12 || 12).padStart(2, "0")}:${["45", "30", "15", "00"][i % 4]} ${h >= 12 ? "PM" : "AM"}`,
      invoiceNo: `INV-${10538 - i}`,
      customer: CUSTOMERS[(i * 3) % 8],
      amount: amountSigned,
      method: METHODS[methodIdx] as PaymentRecord["method"],
      type: type as PaymentRecord["type"],
      status,
      branch: BRANCHES[i % 5 === 0 ? 1 : 0],
      source: "Sample",
    });
  }

  return records;
}

function PaymentRow({
  rec,
  checked,
  onCheckChange,
  menuFor,
  setMenuFor,
  showToast,
}: {
  rec: PaymentRecord;
  checked: boolean;
  onCheckChange: (checked: boolean) => void;
  menuFor: number | null;
  setMenuFor: (id: number | null) => void;
  showToast: (message: string) => void;
}) {
  const isOpen = menuFor === rec.id;
  const menuContent = (
    <div className="inv-row-menu" role="menu">
      <button role="menuitem" onClick={() => { setMenuFor(null); showToast(`View ${rec.transactionId}`); }}>View Details</button>
      <button role="menuitem" onClick={() => { setMenuFor(null); window.print(); }}>Print Receipt</button>
      <button role="menuitem" onClick={() => { setMenuFor(null); showToast(`Download ${rec.transactionId}`); }}>Download CSV</button>
      <button role="menuitem" onClick={() => { setMenuFor(null); showToast(`Show transactions for ${rec.customer}`); }}>Show Customer Transactions</button>
    </div>
  );

  const methodColors: Record<string, string> = {
    Cash: "#dfffdf",
    Wallet: "#fdeeff",
    Card: "transparent",
    UPI: "transparent",
  };

  const methodIcons: Record<string, LucideIcon> = {
    Card: CreditCard,
    UPI: CreditCard,
    Wallet: Wallet,
    Cash: Wallet,
  };

  const MethodIcon = methodIcons[rec.method];

  return (
    <tr>
      <td className="inv-check">
        <input
          type="checkbox"
          checked={checked}
          onChange={() => onCheckChange(!checked)}
          aria-label={`Select ${rec.transactionId}`}
        />
      </td>
      <td>
        <button className="inv-sort" onClick={() => showToast(`View ${rec.transactionId}`)}>{rec.transactionId}</button>
      </td>
      <td>
        {rec.date}<br />
        <span style={{ color: "var(--muted)" }}>{rec.time}</span>
      </td>
      <td>
        <button className="inv-sort" onClick={() => showToast(`View ${rec.invoiceNo}`)}>{rec.invoiceNo}</button>
      </td>
      <td>{rec.customer}</td>
      <td className={rec.amount < 0 ? "text-green-700" : ""} style={{ fontWeight: "bold" }}>{money(rec.amount)}</td>
      <td>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5em" }}>
          <span
            className="inv-method-badge"
            style={{ background: methodColors[rec.method] }}
          >
            <MethodIcon aria-hidden="true" style={{ width: 16, height: 16 }} />
          </span>
          {rec.method}
        </div>
      </td>
      <td>
        <span className={`inv-status ${rec.type === "Refund" ? "s1" : rec.type === "Adjustment" ? "s3" : "s1"}`}>
          {rec.type}
        </span>
      </td>
      <td>
        <span className={`inv-status ${rec.status === "Pending" ? "s2" : rec.status === "Refunded" ? "s5" : "s1"}`}>
          {rec.status === "Pending" ? <Clock aria-hidden="true" /> : rec.status === "Refunded" ? <RotateCcw aria-hidden="true" /> : <CircleCheckBig aria-hidden="true" />}
          {rec.status}
        </span>
      </td>
      <td>
        <div className="inv-actions">
          <button aria-label={`View ${rec.transactionId}`} onClick={() => showToast(`View ${rec.transactionId}`)}>
            <Eye aria-hidden="true" />
          </button>
          <button aria-label={`Download ${rec.transactionId}`} onClick={() => showToast(`Download ${rec.transactionId}`)}>
            <Download aria-hidden="true" style={{ width: 16, height: 16 }} />
          </button>
          <div className={`inv-menu-wrap ${menuFor === rec.id ? "open" : ""}`}>
            <button
              aria-label={`Actions for ${rec.transactionId}`}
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

export default function BillingPaymentsPage() {
  const [records, setRecords] = useState<PaymentRecord[]>(buildPayments);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [dateRange, setDateRange] = useState({ start: 1, end: 15 });
  const [sortField, setSortField] = useState<"transactionId" | "date" | "amount" | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem("salondesk-payments-v1");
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
      if (statusFilter) {
        if (statusFilter === "Pending" && rec.status !== "Pending") return false;
        if (statusFilter === "Refunded" && rec.type !== "Refund") return false;
        if (statusFilter === "Success" && (rec.status !== "Success" || rec.type === "Refund")) return false;
      }
      if (methodFilter && rec.method !== methodFilter) return false;
      if (branchFilter && rec.branch !== branchFilter) return false;
      if (q && ![rec.transactionId, rec.invoiceNo, rec.customer, rec.method, rec.type, String(rec.amount)].some(v => v.toLowerCase().includes(q))) return false;
      return true;
    });
    if (!sortField) return list;
    return [...list].sort((a, b) => {
      const av = sortField === "transactionId" ? a.transactionId : sortField === "date" ? a.date : a.amount;
      const bv = sortField === "transactionId" ? b.transactionId : sortField === "date" ? b.date : b.amount;
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [records, query, statusFilter, methodFilter, branchFilter, sortField, sortAsc]);

  const payments = filtered.filter(r => r.type === "Payment" && r.status === "Success");
  const refunds = filtered.filter(r => r.type === "Refund" && r.status !== "Pending");
  const totalPayments = payments.reduce((sum, r) => sum + r.amount, 0);
  const totalRefunds = refunds.reduce((sum, r) => sum + Math.abs(r.amount), 0);
  const adjustments = filtered.filter(r => r.type === "Adjustment" && r.status !== "Pending").reduce((sum, r) => sum + r.amount, 0);
  const netAmount = totalPayments - totalRefunds + adjustments;

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const allChecked = paged.length > 0 && paged.every((rec) => checked.has(rec.id));

  function toggleSort(field: "transactionId" | "date" | "amount") {
    if (sortField === field) setSortAsc(!sortAsc);
    else { setSortField(field); setSortAsc(true); }
  }

  function exportCSV() {
    const csv = [
      ["Transaction ID", "Date", "Time", "Invoice No.", "Customer", "Amount (₹)", "Payment Method", "Type", "Status", "Branch", "Source"],
      ...filtered.map((rec) => [
        rec.transactionId, rec.date, rec.time, rec.invoiceNo, rec.customer,
        rec.amount, rec.method, rec.type, rec.status, rec.branch, rec.source
      ].join(","))
    ].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = "salondesk-payment-history.csv"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Payment History exported to CSV.");
  }

  function handlePaymentReport() {
    setShowReport(true);
  }

  function closeReport() {
    setShowReport(false);
  }

  const reportData = useMemo(() => {
    const list = checked.size > 0 ? filtered.filter(r => checked.has(r.id)) : filtered;
    const methodBreakdown = METHODS.map(m => ({
      method: m,
      amount: list.filter(r => r.method === m && r.type === "Payment" && r.status === "Success").reduce((sum, r) => sum + r.amount, 0)
    }));
    return {
      totalPayments: list.filter(r => r.type === "Payment" && r.status === "Success").reduce((sum, r) => sum + r.amount, 0),
      totalRefunds: list.filter(r => r.type === "Refund" && r.status !== "Pending").reduce((sum, r) => sum + Math.abs(r.amount), 0),
      adjustments: list.filter(r => r.type === "Adjustment" && r.status !== "Pending").reduce((sum, r) => sum + r.amount, 0),
      methodBreakdown,
      pendingCount: list.filter(r => r.status === "Pending").length,
    };
  }, [filtered, checked]);

  return (
    <div className="invoices-page">
      <BillingPageHeader
        title="Payment History"
        subtitle="View all payments received, with details of invoices, refunds and payment methods."
        actions={[
          { label: "Export", icon: <Download />, onClick: exportCSV },
          { label: "Payment Report", icon: <TrendingUp />, onClick: handlePaymentReport },
        ]}
      />

      <div className="inv-metrics">
        {[
          { label: "Total Payments", value: money(totalPayments), tone: "violet", icon: Wallet },
          { label: "Transactions", value: filtered.length.toString(), tone: "green", icon: Receipt },
          { label: "Successful", value: filtered.filter(r => r.status === "Success" && r.type !== "Refund").length.toString(), tone: "green", icon: CircleCheck },
          { label: "Refunded", value: filtered.filter(r => r.type === "Refund" && r.status !== "Pending").length.toString(), tone: "amber", icon: RotateCcw },
          { label: "Pending", value: filtered.filter(r => r.status === "Pending").length.toString(), tone: "red", icon: Clock },
        ].map((item, index) => (
          <div key={item.label} className={`inv-metric ${item.tone}`}>
            <span className="inv-metric-icon"><item.icon aria-hidden="true" /></span>
            <span className="inv-metric-label">{item.label}<strong>{item.value}</strong></span>
          </div>
        ))}
      </div>

      <div className="inv-toolbar" style={{ gap: "0.5em", flexWrap: "wrap" }}>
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

        <select value={methodFilter} onChange={(e) => { setMethodFilter(e.target.value); setPage(1); }} aria-label="Filter by payment method">
          <option value="">All Payment Methods</option>
          {METHODS.map(m => <option key={m} value={m}>{m}</option>)}
        </select>

        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} aria-label="Filter by status">
          <option value="">All Status</option>
          <option value="Success">Success</option>
          <option value="Pending">Pending</option>
          <option value="Refunded">Refunded</option>
        </select>

        <label className="inv-search" style={{ width: "18em" }}>
          <Search aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setPage(1); }}
            placeholder="Search by transaction ID, invoice no., customer..."
            aria-label="Search payments"
          />
        </label>
      </div>

      <div className="inv-table-wrap">
        <table className="inv-table">
          <thead>
            <tr>
              <th className="inv-check">
                <input type="checkbox" checked={allChecked} onChange={(e) => setChecked(e.target.checked ? new Set(paged.map((rec) => rec.id)) : new Set())} aria-label="Select page" />
              </th>
              <th><button type="button" className="inv-sort" onClick={() => toggleSort("transactionId")}>Transaction ID <ArrowUpDown aria-hidden="true" /></button></th>
              <th><button type="button" className="inv-sort" onClick={() => toggleSort("date")}>Date & Time <ArrowUpDown aria-hidden="true" /></button></th>
              <th>Invoice No.</th>
              <th>Customer</th>
              <th><button type="button" className="inv-sort" onClick={() => toggleSort("amount")}>Amount (₹) <ArrowUpDown aria-hidden="true" /></button></th>
              <th>Payment Method</th>
              <th>Type</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paged.map((rec) => (
              <PaymentRow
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
        <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} transactions{checked.size > 0 ? ` · ${checked.size} selected` : ""}</span>
        <div className="inv-pager">
          <button type="button" aria-label="Previous" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).slice(0, 5).map((n) => <button key={n} type="button" className={n === currentPage ? "active" : ""} onClick={() => setPage(n)}>{n}</button>)}
          <button type="button" aria-label="Next" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
        </div>
        <label>Rows per page: <select value={rowsPerPage} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }}>{ROWS_OPTIONS.map((n) => <option key={n}>{n}</option>)}</select></label>
      </footer>

      {showReport && (
        <div className="inv-report-modal" role="dialog" aria-modal="true" aria-labelledby="report-title">
          <div className="inv-report-content">
            <header>
              <h2 id="report-title">Payment Report</h2>
              <button type="button" onClick={closeReport} aria-label="Close">
                <X aria-hidden="true" />
              </button>
            </header>
            <div className="inv-report-body">
              <p>{`${String(dateRange.start).padStart(2, "0")} Dec – ${String(dateRange.end).padStart(2, "0")} Dec 2026 · ${checked.size > 0 ? checked.size : filtered.length} ${checked.size > 0 ? "selected" : "matching"} transactions`}</p>
              <hr />
              {reportData.methodBreakdown.map(({ method, amount }) => (
                <div key={method} className="inv-report-row">
                  <span>{method} payments</span>
                  <b>{money(amount)}</b>
                </div>
              ))}
              <hr />
              <div className="inv-report-row"><span>Total payments</span><b>{money(reportData.totalPayments)}</b></div>
              <div className="inv-report-row"><span>Refunds</span><b>− {money(reportData.totalRefunds)}</b></div>
              <div className="inv-report-row"><span>Adjustments</span><b>{money(reportData.adjustments)}</b></div>
              <div className="inv-report-row inv-report-net"><span>Net amount</span><b>{money(reportData.totalPayments - reportData.totalRefunds + reportData.adjustments)}</b></div>
              <p style={{ fontSize: "0.75rem", color: "var(--muted)" }}>Demo data · {reportData.pendingCount} pending transactions excluded from totals.</p>
              <div className="inv-report-actions">
                <button type="button" onClick={() => window.print()}>
                  <Printer aria-hidden="true" /> Print Report
                </button>
                <button type="button" className="billing-primary" onClick={exportCSV}>
                  <Download aria-hidden="true" /> Export Transactions
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="inv-toast" role="status">{toast}</div>}
    </div>
  );
}