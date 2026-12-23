"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CreditCard,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
} from "lucide-react";
import { apiFetch } from "@/lib/auth-client";
import { useConfirmStore } from "@/store/confirmStore";
import AddExpenseModal, {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  type ExpenseFormValues,
} from "./add-expense-modal";
import "../../styles/expenses.css";

interface Expense {
  id: string;
  expenseNumber: string;
  title: string;
  category: string;
  amount: number;
  expenseDate: string;
  paymentMethod: string;
  status: "Paid" | "Pending" | "Overdue";
  storedStatus: string;
  vendor: string | null;
  referenceNo: string | null;
  notes: string;
  createdAt: string;
}

interface ExpenseSummary {
  total: number;
  paid: number;
  pending: number;
  overdue: number;
  thisMonth: number;
  byCategory: Record<string, number>;
}

const PAGE_SIZES = [8, 16, 32];

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function dateLabel(date: string): string {
  if (!date) return "—";
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "numeric",
  });
}

function toFormValues(expense: Expense): ExpenseFormValues {
  return {
    expenseNumber: expense.expenseNumber,
    title: expense.title,
    category: expense.category,
    amount: expense.amount,
    expenseDate: expense.expenseDate,
    paymentMethod: expense.paymentMethod,
    status: expense.status,
    vendor: expense.vendor ?? "",
    referenceNo: expense.referenceNo ?? "",
    notes: expense.notes ?? "",
  };
}

/** Expenses & Payments dashboard — wired to /api/v1/expenses. */
function ExpensesPage() {
  const confirmDialog = useConfirmStore((store) => store.confirm);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<ExpenseSummary>({
    total: 0, paid: 0, pending: 0, overdue: 0, thisMonth: 0, byCategory: {},
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [method, setMethod] = useState("");
  const [from, setFrom] = useState("");
  const [through, setThrough] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3200);
  }

  // Named function + direct call (same pattern as the other API-driven pages).
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await apiFetch<{ expenses: Expense[]; summary: ExpenseSummary }>(
          "/api/v1/expenses",
        );
        if (active) {
          setExpenses(data.expenses);
          setSummary(data.summary);
        }
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : "Could not load expenses.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  async function refresh() {
    const data = await apiFetch<{ expenses: Expense[]; summary: ExpenseSummary }>(
      "/api/v1/expenses",
    );
    setExpenses(data.expenses);
    setSummary(data.summary);
  }

  async function retryLoad() {
    setLoading(true);
    setLoadError(null);
    try {
      await refresh();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load expenses.");
    } finally {
      setLoading(false);
    }
  }

  /** Next free EXP-#### number based on the highest numeric suffix in use. */
  const initialNumber = useMemo(() => {
    const max = expenses.reduce((highest, expense) => {
      const digits = Number(expense.expenseNumber.replace(/\D/g, ""));
      return Number.isFinite(digits) ? Math.max(highest, digits) : highest;
    }, 0);
    return `EXP-${String(max + 1).padStart(4, "0")}`;
  }, [expenses]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return expenses.filter((expense) =>
      (!category || expense.category === category) &&
      (!status || expense.status === status) &&
      (!method || expense.paymentMethod === method) &&
      (!from || expense.expenseDate >= from) &&
      (!through || expense.expenseDate <= through) &&
      (!q || `${expense.expenseNumber} ${expense.title} ${expense.category} ${expense.vendor ?? ""} ${expense.referenceNo ?? ""}`.toLowerCase().includes(q)),
    );
  }, [expenses, category, status, method, from, through, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const categoriesPresent = useMemo(
    () => Object.entries(summary.byCategory).sort((a, b) => b[1] - a[1]),
    [summary.byCategory],
  );

  function openCreate() { setEditing(null); setModalOpen(true); }
  function openEdit(expense: Expense) { setEditing(expense); setModalOpen(true); }

  async function saveExpense(values: ExpenseFormValues) {
    const form = new FormData();
    form.set("expenseNumber", values.expenseNumber);
    form.set("title", values.title);
    form.set("category", values.category);
    form.set("amount", String(values.amount));
    form.set("expenseDate", values.expenseDate);
    form.set("paymentMethod", values.paymentMethod);
    form.set("status", values.status.toLowerCase());
    form.set("vendor", values.vendor);
    form.set("referenceNo", values.referenceNo);
    form.set("notes", values.notes);

    if (editing) {
      await apiFetch(`/api/v1/expenses/${editing.id}`, { method: "PATCH", body: form });
      showToast(`${values.title} updated.`);
    } else {
      await apiFetch("/api/v1/expenses", { method: "POST", body: form });
      showToast(`${values.title} added.`);
    }
    await refresh();
    setModalOpen(false);
    setEditing(null);
  }

  async function markStatus(expense: Expense, next: "Paid" | "Pending") {
    try {
      const form = new FormData();
      form.set("status", next.toLowerCase());
      await apiFetch(`/api/v1/expenses/${expense.id}`, { method: "PATCH", body: form });
      await refresh();
      showToast(`${expense.expenseNumber} marked ${next}.`);
    } catch {
      showToast("Could not update the status.");
    }
  }

  async function remove(expense: Expense) {
    const confirmed = await confirmDialog({
      title: "Delete expense?",
      message: `${expense.title} (${expense.expenseNumber}) will be permanently removed. This action cannot be undone.`,
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/v1/expenses/${expense.id}`, { method: "DELETE" });
      await refresh();
      showToast(`${expense.title} deleted.`);
    } catch {
      showToast("Could not delete the expense.");
    }
  }

  function exportCsv() {
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [
      ["Expense No.", "Date", "Title", "Category", "Vendor", "Amount (INR)", "Payment Method", "Status", "Reference", "Notes"],
      ...filtered.map((e) => [
        e.expenseNumber, e.expenseDate, e.title, e.category, e.vendor ?? "",
        e.amount, e.paymentMethod, e.status, e.referenceNo ?? "", e.notes,
      ]),
    ].map((row) => row.map(quote).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `salondesk-expenses-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Expenses exported to CSV.");
  }

  const stats = [
    { label: "Total Expenses", value: money(summary.total), icon: Wallet, tone: "purple" },
    { label: "Paid", value: money(summary.paid), icon: Receipt, tone: "green" },
    { label: "Pending / Overdue", value: money(summary.pending + summary.overdue), icon: CircleAlert, tone: "orange" },
    { label: "This Month", value: money(summary.thisMonth), icon: CalendarDays, tone: "amber" },
  ];

  return (
    <div className="ex-page">
      <section className="ex-intro">
        <div>
          <h1>Expenses &amp; Payments</h1>
          <p>Track every outgoing payment, category and pending payable in one place.</p>
        </div>
        <div className="ex-actions">
          <button type="button" onClick={exportCsv}><ArrowDownToLine aria-hidden="true" /> Export</button>
          <button type="button" className="primary" onClick={openCreate}><Plus aria-hidden="true" /> Add Expense</button>
        </div>
      </section>

      <section className="ex-stats" aria-label="Expenses summary">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <div className="ex-stat" key={label}>
            <span className={`ex-stat-icon ${tone}`}><Icon aria-hidden="true" /></span>
            <div><span>{label}</span><strong>{value}</strong></div>
          </div>
        ))}
      </section>

      {categoriesPresent.length > 0 && (
        <section className="ex-categories" aria-label="Spend by category">
          <h2>By Category</h2>
          <div className="ex-category-list">
            {categoriesPresent.map(([name, amount]) => (
              <button type="button" key={name} className={category === name ? "active" : ""} onClick={() => { setCategory(category === name ? "" : name); setPage(1); }}>
                <span>{name}</span><strong>{money(amount)}</strong>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="ex-panel">
        <div className="ex-filters">
          <select aria-label="Expense category" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
            <option value="">All Categories</option>
            {EXPENSE_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
          </select>
          <select aria-label="Expense status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            <option value="">All Status</option>
            <option>Paid</option><option>Pending</option><option>Overdue</option>
          </select>
          <select aria-label="Payment method" value={method} onChange={(event) => { setMethod(event.target.value); setPage(1); }}>
            <option value="">All Methods</option>
            {PAYMENT_METHODS.map((item) => <option key={item}>{item}</option>)}
          </select>
          <label className="ex-date-range">
            <CalendarDays aria-hidden="true" />
            <input type="date" aria-label="From date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} />
            <span>–</span>
            <input type="date" aria-label="Through date" value={through} min={from || undefined} onChange={(event) => { setThrough(event.target.value); setPage(1); }} />
          </label>
          <label className="ex-search">
            <Search aria-hidden="true" />
            <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search by expense no., title, vendor..." aria-label="Search expenses" />
          </label>
        </div>

        {loading ? (
          <p className="ex-nothing">Loading expenses…</p>
        ) : loadError ? (
          <p className="ex-nothing">{loadError} <button type="button" onClick={() => void retryLoad()}><RefreshCw aria-hidden="true" /> Retry</button></p>
        ) : (
          <div className="ex-table-wrap">
            <table className="ex-table">
              <thead>
                <tr>
                  <th>Expense No.</th><th>Date</th><th>Title</th><th>Category</th>
                  <th>Vendor / Payee</th><th>Amount</th><th>Payment</th><th>Status</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((expense) => (
                  <tr key={expense.id}>
                    <td className="ex-code">{expense.expenseNumber}</td>
                    <td>{dateLabel(expense.expenseDate)}</td>
                    <td>
                      <strong>{expense.title}</strong>
                      {expense.referenceNo && <small>Ref: {expense.referenceNo}</small>}
                    </td>
                    <td><span className={`ex-category category-${expense.category.toLowerCase().replaceAll(/[^a-z]+/g, "-")}`}>{expense.category}</span></td>
                    <td>{expense.vendor || "—"}</td>
                    <td className="ex-amount">{money(expense.amount)}</td>
                    <td><span className="ex-method"><CreditCard aria-hidden="true" /> {expense.paymentMethod}</span></td>
                    <td><span className={`ex-status ${expense.storedStatus}`}>{expense.status}</span></td>
                    <td>
                      <div className="ex-row-actions">
                        {expense.status !== "Paid" && (
                          <button type="button" title="Mark as paid" aria-label={`Mark ${expense.expenseNumber} as paid`} onClick={() => void markStatus(expense, "Paid")}><Check aria-hidden="true" /></button>
                        )}
                        <button type="button" title="Edit expense" aria-label={`Edit ${expense.expenseNumber}`} onClick={() => openEdit(expense)}><Pencil aria-hidden="true" /></button>
                        <button type="button" className="danger" title="Delete expense" aria-label={`Delete ${expense.expenseNumber}`} onClick={() => void remove(expense)}><Trash2 aria-hidden="true" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                {visible.length === 0 && (
                  <tr><td className="ex-empty" colSpan={9}>{expenses.length === 0 ? "No expenses recorded yet. Add your first expense." : "No expenses match these filters."}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        <footer className="ex-footer">
          <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of {filtered.length.toLocaleString("en-IN")} expenses</span>
          <div className="ex-pager">
            <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((n) => (
              <button type="button" key={n} className={n === currentPage ? "active" : ""} onClick={() => setPage(n)}>{n}</button>
            ))}
            <button type="button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
          </div>
          <label className="ex-size">Rows per page
            <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
              {PAGE_SIZES.map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
        </footer>
      </section>

      {modalOpen && (
        <AddExpenseModal
          initialNumber={initialNumber}
          expense={editing ? toFormValues(editing) : null}
          onClose={() => { setModalOpen(false); setEditing(null); }}
          onSave={saveExpense}
        />
      )}
      {toast && <div className="ex-toast" role="status">{toast}</div>}
    </div>
  );
}

export default ExpensesPage;