"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, Receipt, X } from "lucide-react";
import { ApiRequestError } from "@/lib/auth-client";
import "../../styles/expenses.css";

export const EXPENSE_CATEGORIES = [
  "Rent", "Utilities", "Staff Salaries", "Inventory Purchase",
  "Marketing & Ads", "Salon Supplies", "Maintenance", "Equipment",
  "Transport", "Other",
];
export const PAYMENT_METHODS = ["Cash", "UPI", "Card", "Bank Transfer", "Cheque"];

// T22: money-out events that are not classified as expenses.
export const ENTRY_TYPES: Array<{ value: string; label: string; hint: string }> = [
  { value: "expense", label: "Expense", hint: "Money spent for the salon" },
  { value: "cash_withdrawal", label: "Cash withdrawal", hint: "Cash taken from the drawer" },
  { value: "staff_advance", label: "Staff advance", hint: "Money advanced to a staff member" },
  { value: "supplier_payment", label: "Supplier payment", hint: "Payment towards a purchase order" },
];

export interface ExpenseFormValues {
  expenseNumber: string;
  title: string;
  category: string;
  amount: number;
  expenseDate: string;
  paymentMethod: string;
  status: "Paid" | "Pending" | "Overdue";
  vendor: string;
  referenceNo: string;
  notes: string;
  entryType: string;
}

function errorText(err: unknown): string {
  if (err instanceof ApiRequestError && err.body && typeof err.body === "object") {
    const fieldErrors = (err.body as { fieldErrors?: Record<string, string> }).fieldErrors;
    const first = fieldErrors && Object.values(fieldErrors)[0];
    if (first) return first;
  }
  return err instanceof Error && err.message
    ? err.message
    : "Could not save the expense. Please try again.";
}

function today(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Add / Edit Expense modal. */
export default function AddExpenseModal({
  initialNumber,
  expense,
  onClose,
  onSave,
}: {
  initialNumber: string;
  expense?: ExpenseFormValues | null;
  onClose: () => void;
  onSave: (values: ExpenseFormValues) => Promise<void>;
}) {
  const [expenseNumber, setExpenseNumber] = useState(expense?.expenseNumber ?? initialNumber);
  const [title, setTitle] = useState(expense?.title ?? "");
  const [category, setCategory] = useState(expense?.category ?? EXPENSE_CATEGORIES[0]);
  const [entryType, setEntryType] = useState(expense?.entryType ?? "expense");
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [expenseDate, setExpenseDate] = useState(expense?.expenseDate ?? today());
  const [paymentMethod, setPaymentMethod] = useState(expense?.paymentMethod ?? PAYMENT_METHODS[1]);
  const [status, setStatus] = useState<ExpenseFormValues["status"]>(expense?.status ?? "Paid");
  const [vendor, setVendor] = useState(expense?.vendor ?? "");
  const [referenceNo, setReferenceNo] = useState(expense?.referenceNo ?? "");
  const [notes, setNotes] = useState(expense?.notes ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const value = Number(amount);
    if (!title.trim() || !expenseDate || !Number.isFinite(value) || value <= 0) {
      setError("Enter a title, date and amount greater than zero.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await onSave({
        expenseNumber: expenseNumber.trim().toUpperCase(),
        title: title.trim(),
        category,
        amount: value,
        expenseDate,
        paymentMethod,
        status,
        vendor: vendor.trim(),
        referenceNo: referenceNo.trim(),
        notes: notes.trim(),
        entryType,
      });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="ex-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
      <form className="ex-dialog" role="dialog" aria-modal="true" aria-labelledby="ex-modal-title" onSubmit={submit}>
        <header className="ex-dialog-head">
          <span className="ex-dialog-icon" aria-hidden="true"><Receipt /></span>
          <div>
            <h2 id="ex-modal-title">{expense ? "Edit Expense" : "Add Expense"}</h2>
            <p>Record an outgoing payment with category, payee and status.</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} disabled={saving}><X aria-hidden="true" /></button>
        </header>

        <div className="ex-dialog-body">
          {/* T22: amount-first entry — the amount is what the worker knows
              first ("₹50 for cleaning"), then tap a category tile. */}
          <label className="ex-field ex-wide ex-amount-first">
            <span>Amount (₹) <em>*</em></span>
            <input required type="number" inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0" autoFocus />
          </label>

          <div className="ex-field ex-wide">
            <span>What kind of payment? <em>*</em></span>
            <select value={entryType} onChange={(event) => setEntryType(event.target.value)}>
              {ENTRY_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label} — {item.hint}</option>)}
            </select>
          </div>

          <div className="ex-field ex-wide">
            <span>Category <em>*</em></span>
            <div className="ex-tiles" role="radiogroup" aria-label="Category">
              {EXPENSE_CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  role="radio"
                  aria-checked={category === item}
                  className={category === item ? "active" : ""}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="ex-form-grid">
            <label className="ex-field ex-wide">
              <span>Title <em>*</em></span>
              <input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. December shop rent" />
            </label>
            <label className="ex-field">
              <span>Expense No. <em>*</em></span>
              <input required maxLength={24} value={expenseNumber} readOnly={Boolean(expense)} onChange={(event) => setExpenseNumber(event.target.value.toUpperCase())} />
            </label>
            <label className="ex-field">
              <span>Expense Date <em>*</em></span>
              <input required type="date" value={expenseDate} onChange={(event) => setExpenseDate(event.target.value)} />
            </label>
            <label className="ex-field">
              <span>Payment Method <em>*</em></span>
              <select required value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                {PAYMENT_METHODS.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="ex-field">
              <span>Status <em>*</em></span>
              <select required value={status} onChange={(event) => setStatus(event.target.value as ExpenseFormValues["status"])}>
                <option>Paid</option><option>Pending</option><option>Overdue</option>
              </select>
            </label>
            <label className="ex-field">
              <span>Vendor / Payee</span>
              <input maxLength={120} value={vendor} onChange={(event) => setVendor(event.target.value)} placeholder="e.g. Pune Mall Estates" />
            </label>
            <label className="ex-field">
              <span>Reference No.</span>
              <input maxLength={60} value={referenceNo} onChange={(event) => setReferenceNo(event.target.value)} placeholder="Invoice / UTR / receipt no." />
            </label>
            <label className="ex-field ex-wide">
              <span>Notes</span>
              <textarea rows={3} maxLength={300} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Internal notes about this payment..." />
              <small className="ex-counter">{notes.length}/300</small>
            </label>
          </div>
          {error && <p className="ex-error" role="alert">{error}</p>}
        </div>

        <footer className="ex-dialog-actions">
          <button type="button" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="primary" disabled={saving}>
            <Check aria-hidden="true" /> {saving ? "Saving…" : expense ? "Save Changes" : "Add Expense"}
          </button>
        </footer>
      </form>
    </div>
  );
}
