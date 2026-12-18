"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
  Download,
  Edit,
  Eye,
  Filter,
  MoreHorizontal,
  Plus,
  Receipt,
  Search,
  TrendingUp,
  X,
  type LucideIcon,
} from "lucide-react";
import { BillingPageHeader, BillingSubNav } from "./billing-subnav";
import InvoiceRow from "./invoice-row";
import NewInvoiceModal from "./new-invoice-modal";
import "../../styles/billing-invoices.css";

interface Invoice {
  id: number;
  invoiceNo: string;
  date: string;
  time: string;
  customer: string;
  service: string;
  staff: string;
  amount: number;
  discount: number;
  tax: number;
  total: number;
  status: "Paid" | "Pending" | "Partial" | "Cancelled" | "Refunded";
  method: string;
  source: string;
}

const STATUS_LABELS: Array<{ label: string; icon: LucideIcon }> = [
  { label: "All Invoices", icon: Receipt },
  { label: "Paid", icon: CircleCheck },
  { label: "Pending", icon: Clock },
  { label: "Partial", icon: CalendarDays },
  { label: "Cancelled", icon: X },
  { label: "Refunded", icon: CalendarDays },
];

const ROWS_OPTIONS = [10, 25, 50, 100];

function buildInvoices(): Invoice[] {
  const services = ["Haircut", "Hair Colour", "Facial", "Hair Spa", "Manicure", "Pedicure", "De-Tan Facial", "Beard Trim", "Keratin Treatment", "Hair Smoothening"];
  const staff = ["Aman", "Neha", "Raj", "Pooja"];
  const methods = ["Cash", "Card", "UPI", "Wallet"];
  const sources = ["POS", "Online", "Walk-in"];

  const invoices: Invoice[] = [];
  for (let i = 1; i <= 150; i++) {
    const date = new Date(2026, 11, 1 + (i % 15));
    const service = services[(i - 1) % services.length];
    const staffMember = staff[(i - 1) % staff.length];
    const amount = 499 + (i * 37) % 4500;
    const discount = i % 5 === 0 ? (i % 3) * 50 : 0;
    const tax = Math.round((amount - (amount * 0.1)) * 0.18);
    const total = amount - Math.floor(amount * 0.1) + tax;
    const status: Invoice["status"] = i % 7 === 0 ? "Cancelled" : i % 7 === 1 ? "Refunded" : i % 7 === 2 ? "Pending" : i % 7 === 3 ? "Partial" : "Paid";

    invoices.push({
      id: i,
      invoiceNo: `INV-${String(i).padStart(5, "0")}`,
      date: new Date(2026, 11, 1 + (i % 15)).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
      time: `${String(9 + (i % 9)).padStart(2, "0")}:${String((i * 7) % 60).padStart(2, "0")}`,
      customer: `Customer ${String(i).padStart(3, "0")}`,
      service,
      staff: staffMember,
      amount,
      discount,
      tax,
      total,
      status,
      method: methods[(i - 1) % methods.length],
      source: sources[(i - 1) % sources.length],
    });
  }
  return invoices;
}

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function BillingInvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>(buildInvoices);
  const [statusFilter, setStatusFilter] = useState(0);
  const [query, setQuery] = useState("");
  const [sortField, setSortField] = useState<"invoiceNo" | "date" | "total" | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showNewInvoice, setShowNewInvoice] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem("salondesk-invoices-v1");
        if (stored) setInvoices(JSON.parse(stored));
      } catch { /* fall back to sample data */ }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const statusLabels = ["Paid", "Pending", "Partial", "Cancelled", "Refunded"];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = invoices.filter((inv) =>
      (statusFilter === 0 || inv.status === ["Paid", "Pending", "Partial", "Cancelled", "Refunded"][statusFilter - 1]) &&
      (!q || `${inv.invoiceNo} ${inv.customer} ${inv.service} ${inv.staff}`.toLowerCase().includes(q))
    );
    if (!sortField) return list;
    return [...list].sort((a, b) => {
      const av = sortField === "invoiceNo" ? a.invoiceNo : sortField === "date" ? a.date : a.total;
      const bv = sortField === "invoiceNo" ? b.invoiceNo : sortField === "date" ? b.date : b.total;
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [invoices, statusFilter, query, sortField, sortAsc]);

  const statusCounts = useMemo(() => {
    const counts = statusLabels.map(() => 0);
    invoices.forEach((inv) => { counts[statusLabels.indexOf(inv.status)]++; });
    return [invoices.length, ...counts];
  }, [invoices]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const allChecked = paged.length > 0 && paged.every((inv) => checked.has(inv.id));

  function toggleSort(field: "invoiceNo" | "date" | "total") {
    if (sortField === field) setSortAsc(!sortAsc);
    else { setSortField(field); setSortAsc(true); }
  }

  function exportCSV() {
    const csv = [
      ["Invoice No.", "Date", "Time", "Customer", "Service", "Staff", "Amount", "Discount", "Tax", "Total", "Status", "Method", "Source"],
      ...filtered.map((inv) => [
        inv.invoiceNo, inv.date, inv.time, inv.customer, inv.service, inv.staff,
        inv.amount, inv.discount, inv.tax, inv.total, inv.status, inv.method, inv.source
      ].join(","))
    ].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = "salondesk-invoices.csv"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Invoices exported to CSV.");
  }

  function handleNewInvoice() {
    setShowNewInvoice(true);
  }

  function handleNewInvoiceSubmit(data: {
    customerId: number | null;
    invoiceDate: string;
    dueDate: string;
    staffId: number | null;
    invoiceType: string;
    lines: Array<{ itemId: number; quantity: number; discount: number; tax: number }>;
    notes: string;
    paymentMethod: number;
    notifyCustomer: boolean;
    deliveryChannels: { email: boolean; whatsapp: boolean };
  }) {
    // For now, just show a toast. In a real app, this would create the invoice.
    showToast(`Invoice created for customer ${data.customerId} with ${data.lines.length} items`);
    setShowNewInvoice(false);
  }

  return (
    <div className="invoices-page">
      <BillingPageHeader
        title="Invoices"
        subtitle="View, filter and manage all invoices."
        actions={[
          { label: "New Invoice", icon: <Plus />, primary: true, onClick: handleNewInvoice },
          { label: "Export", icon: <Download />, onClick: exportCSV },
        ]}
      />

      <div className="inv-metrics">
        {["Total Invoices", "Total Sales", "Paid Amount", "Pending Amount", "Refunds"].map((label, index) => {
          const values = [
            invoices.length,
            money(invoices.reduce((sum, inv) => sum + inv.total, 0)),
            money(invoices.filter((inv) => inv.status === "Paid").reduce((sum, inv) => sum + inv.total, 0)),
            money(invoices.filter((inv) => inv.status === "Pending").reduce((sum, inv) => sum + inv.total, 0)),
            money(invoices.filter((inv) => inv.status === "Refunded").reduce((sum, inv) => sum + inv.total, 0)),
          ];
          const tones = ["violet", "green", "green", "amber", "red"];
          const icons = [Receipt, TrendingUp, CircleCheck, Clock, CalendarDays];
          const Icon = icons[index];
          return (
            <div key={label} className={`inv-metric ${tones[index]}`}>
              <span className="inv-metric-icon"><Icon aria-hidden="true" /></span>
              <span className="inv-metric-label">{label}<strong>{values[index]}</strong></span>
            </div>
          );
        })}
      </div>

      <div className="inv-toolbar">
        <label className="inv-search">
          <Search aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder="Search invoices..." aria-label="Search invoices" />
        </label>
        <select value={statusFilter} onChange={(e) => { setStatusFilter(Number(e.target.value)); setPage(1); }} aria-label="Filter by status">
          {STATUS_LABELS.map((item, index) => <option key={item.label} value={index}>{item.label} ({index === 0 ? invoices.length : invoices.filter((inv) => inv.status === ["Paid", "Pending", "Partial", "Cancelled", "Refunded"][index - 1]).length})</option>)}
        </select>
      </div>

      <div className="inv-table-wrap">
        <table className="inv-table">
          <thead>
            <tr>
              <th className="inv-check">
                <input type="checkbox" checked={allChecked} onChange={(e) => setChecked(e.target.checked ? new Set(paged.map((inv) => inv.id)) : new Set())} aria-label="Select page" />
              </th>
              <th><button type="button" className="inv-sort" onClick={() => toggleSort("invoiceNo")}>Invoice No. <ArrowUpDown aria-hidden="true" /></button></th>
              <th><button type="button" className="inv-sort" onClick={() => toggleSort("date")}>Date <ArrowUpDown aria-hidden="true" /></button></th>
              <th>Time</th>
              <th>Customer</th>
              <th>Service</th>
              <th>Staff</th>
              <th>Amount</th>
              <th>Disc.</th>
              <th>Tax</th>
              <th><button type="button" className="inv-sort" onClick={() => toggleSort("total")}>Total <ArrowUpDown aria-hidden="true" /></button></th>
              <th>Status</th>
              <th>Method</th>
              <th>Source</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paged.map((inv) => (
              <InvoiceRow
                key={inv.id}
                inv={inv}
                checked={checked.has(inv.id)}
                onCheckChange={(checked) => setChecked((prev) => {
                  const next = new Set(prev);
                  if (checked) next.delete(inv.id);
                  else next.add(inv.id);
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
        <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} invoices</span>
        <div className="inv-pager">
          <button type="button" aria-label="Previous" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).slice(0, 5).map((n) => <button key={n} type="button" className={n === currentPage ? "active" : ""} onClick={() => setPage(n)}>{n}</button>)}
          <button type="button" aria-label="Next" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
        </div>
        <label>Rows per page: <select value={rowsPerPage} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }}>{ROWS_OPTIONS.map((n) => <option key={n}>{n}</option>)}</select></label>
      </footer>

      {toast && <div className="inv-toast" role="status">{toast}</div>}
      <NewInvoiceModal isOpen={showNewInvoice} onClose={() => setShowNewInvoice(false)} onSubmit={handleNewInvoiceSubmit} />
    </div>
  );
}

export default BillingInvoicesPage;