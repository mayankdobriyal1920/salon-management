"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CalendarDays,
  Check,
  Package,
  Plus,
  ShoppingCart,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import type { Product, Supplier } from "./inventory-dashboard";
import "../../styles/purchase-order-modal.css";

const GST_RATE = 0.18;
const PAYMENT_TERMS = [
  "Net 30 Days", "Net 15 Days", "Net 45 Days", "Net 60 Days",
  "Due on Receipt", "Advance Payment",
];
const DELIVERY_METHODS = ["Standard Delivery", "Express Delivery", "Store Pickup"];
const STEPS = [
  { title: "PO Details", subtitle: "Basic information" },
  { title: "Add Items", subtitle: "Select products and quantity" },
  { title: "Terms & Delivery", subtitle: "Payment, delivery and notes" },
  { title: "Review & Create", subtitle: "Confirm and save PO" },
];

export interface PurchaseOrderLineValue {
  productId: string;
  productName: string;
  sku: string;
  barcode: string;
  unit: string;
  quantity: number;
  unitPrice: number;
}

export interface PurchaseOrderFormValues {
  poNumber: string;
  poDate: string;
  expectedDate: string;
  supplier: string;
  billingLocation: string;
  status: "Pending" | "Draft" | "Cancelled";
  paymentTerms: string;
  deliveryMethod: string;
  notes: string;
  items: PurchaseOrderLineValue[];
}

function dateOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/** Create Purchase Order modal — 4-step wizard matching the desktop design. */
export default function PurchaseOrderModal({
  initialPoNumber,
  initialProductId,
  products,
  suppliers,
  onClose,
  onSave,
}: {
  initialPoNumber: string;
  /** Pre-add this product when opening the modal from a product's row menu. */
  initialProductId?: string | null;
  products: Product[];
  suppliers: Supplier[];
  onClose: () => void;
  onSave: (values: PurchaseOrderFormValues) => Promise<void>;
}) {
  const preselected = initialProductId
    ? products.find((product) => product.id === initialProductId)
    : undefined;
  const [step, setStep] = useState(0);
  const poNumber = initialPoNumber;
  const [poDate, setPoDate] = useState(dateOffset(0));
  const [expectedDate, setExpectedDate] = useState(dateOffset(7));
  const [supplier, setSupplier] = useState(suppliers[0]?.name ?? "");
  const [billingLocation, setBillingLocation] = useState("Main Branch, Pune");
  const [status, setStatus] = useState<"Pending" | "Cancelled">("Pending");
  const [paymentTerms, setPaymentTerms] = useState(PAYMENT_TERMS[0]);
  const [deliveryMethod, setDeliveryMethod] = useState(DELIVERY_METHODS[0]);
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<PurchaseOrderLineValue[]>(
    preselected
      ? [{
          productId: preselected.id,
          productName: preselected.name,
          sku: preselected.sku,
          barcode: preselected.barcode,
          unit: preselected.unit,
          quantity: 1,
          unitPrice: preselected.unitCost,
        }]
      : [],
  );
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedSupplier = suppliers.find((entry) => entry.name === supplier);

  const totals = useMemo(() => {
    const subTotal = Number(
      items.reduce((sum, item) => sum + Number((item.quantity * item.unitPrice).toFixed(2)), 0).toFixed(2),
    );
    const taxAmount = Number((subTotal * GST_RATE).toFixed(2));
    return { subTotal, taxAmount, totalAmount: Number((subTotal + taxAmount).toFixed(2)) };
  }, [items]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  function validateStep(target: number): boolean {
    if (target === 0 || target > 0) {
      if (!supplier) { setError("Choose a supplier."); setStep(0); return false; }
      if (!poDate || !expectedDate || expectedDate < poDate) {
        setError("Expected delivery must be on or after the PO date.");
        setStep(0);
        return false;
      }
    }
    if (target === 2 || target > 2) {
      if (items.length === 0) { setError("Add at least one product to the purchase order."); setStep(1); return false; }
      if (items.some((item) => !Number.isInteger(item.quantity) || item.quantity <= 0)) {
        setError("Every line item needs a quantity of at least 1.");
        setStep(1);
        return false;
      }
    }
    setError("");
    return true;
  }

  function addItem() {
    const q = search.trim().toLowerCase();
    const product = q
      ? products.find((entry) =>
          `${entry.name} ${entry.sku} ${entry.barcode}`.toLowerCase().includes(q),
        )
      : undefined;
    if (!product) {
      setError("Search and select a product from inventory first.");
      return;
    }
    if (items.some((item) => item.productId === product.id)) {
      setError("That product is already in this order.");
      return;
    }
    setItems((current) => [
      ...current,
      {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        barcode: product.barcode,
        unit: product.unit,
        quantity: 1,
        unitPrice: product.unitCost,
      },
    ]);
    setSearch("");
    setError("");
  }

  function updateLine(productId: string, field: "quantity" | "unitPrice", raw: string) {
    const value = Number(raw);
    setItems((current) =>
      current.map((item) =>
        item.productId === productId
          ? { ...item, [field]: Number.isFinite(value) ? value : 0 }
          : item,
      ),
    );
  }

  function removeLine(productId: string) {
    setItems((current) => current.filter((item) => item.productId !== productId));
  }

  async function save(draft: boolean) {
    if (saving || !validateStep(3)) return;
    setSaving(true);
    setError("");
    try {
      await onSave({
        poNumber: poNumber.trim().toUpperCase(),
        poDate,
        expectedDate,
        supplier,
        billingLocation,
        // Save as Draft always overrides the selected status; otherwise keep
        // Pending (or Cancelled if explicitly chosen).
        status: draft ? "Draft" : status,
        paymentTerms,
        deliveryMethod,
        notes: notes.trim(),
        items,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the purchase order.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="po-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
      <section className="po-modal" role="dialog" aria-modal="true" aria-labelledby="po-modal-title">
        <header className="po-modal-top">
          <span className="po-modal-top-icon" aria-hidden="true"><ShoppingCart /></span>
          <div className="po-modal-top-copy">
            <h1 id="po-modal-title">Create Purchase Order</h1>
            <p>Create a new purchase order to procure inventory from a supplier.</p>
          </div>
          <button type="button" className="po-modal-close" aria-label="Close order form" onClick={onClose} disabled={saving}>
            <X aria-hidden="true" />
          </button>
        </header>

        <div className="po-modal-layout">
          <nav className="po-steps" aria-label="Purchase order form sections">
            {STEPS.map((entry, index) => (
              <button
                key={entry.title}
                type="button"
                className={step === index ? "active" : ""}
                aria-current={step === index ? "step" : undefined}
                onClick={() => { setError(""); setStep(index); }}
              >
                <b>{index + 1}</b>
                <span>{entry.title}<small>{entry.subtitle}</small></span>
              </button>
            ))}
          </nav>

          <form
            className="po-modal-content"
            id="po-form"
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              void save(false);
            }}
          >
            {step === 0 && (
              <section className="po-panel">
                <h2 className="po-panel-head"><Package aria-hidden="true" /> Purchase Order Details</h2>
                <div className="po-grid">
                  <label className="po-field">
                    <span>PO No. <em>*</em></span>
                    <span className="po-box"><input value={poNumber} readOnly aria-label="PO number" /></span>
                  </label>
                  <label className="po-field">
                    <span>PO Date <em>*</em></span>
                    <span className="po-box">
                      <CalendarDays aria-hidden="true" />
                      <input type="date" value={poDate} required onChange={(event) => setPoDate(event.target.value)} />
                    </span>
                  </label>
                  <label className="po-field">
                    <span>Expected Delivery <em>*</em></span>
                    <span className="po-box">
                      <CalendarDays aria-hidden="true" />
                      <input type="date" value={expectedDate} required min={poDate} onChange={(event) => setExpectedDate(event.target.value)} />
                    </span>
                  </label>
                </div>
                <div className="po-grid">
                  <label className="po-field">
                    <span>Supplier <em>*</em></span>
                    <span className="po-box">
                      <select value={supplier} required onChange={(event) => setSupplier(event.target.value)}>
                        <option value="">Select supplier</option>
                        {suppliers.map((entry) => <option key={entry.id} value={entry.name}>{entry.name}</option>)}
                      </select>
                    </span>
                  </label>
                  <label className="po-field">
                    <span>Billing Location <em>*</em></span>
                    <span className="po-box">
                      <select value={billingLocation} onChange={(event) => setBillingLocation(event.target.value)}>
                        <option>Main Branch, Pune</option>
                      </select>
                    </span>
                  </label>
                  <label className="po-field">
                    <span>Status</span>
                    <span className="po-box">
                      <select value={status} onChange={(event) => setStatus(event.target.value as "Pending" | "Cancelled")}>
                        <option>Pending</option>
                        <option>Cancelled</option>
                      </select>
                    </span>
                  </label>
                </div>
                <div className="po-supplier-card">
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5" />
                    <path d="M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244" />
                    <path d="M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05" />
                  </svg>
                  <div>
                    <h2>Supplier Details</h2>
                    {selectedSupplier ? (
                      <>
                        <strong>{selectedSupplier.name}</strong>
                        <small>
                          {selectedSupplier.contact}
                          {selectedSupplier.phone ? ` · ${selectedSupplier.phone}` : ""}
                          {selectedSupplier.email ? ` · ${selectedSupplier.email}` : ""}
                        </small>
                        {selectedSupplier.gstin && <small>GSTIN: {selectedSupplier.gstin}</small>}
                      </>
                    ) : (
                      <span className="po-supplier-empty">Choose a supplier to see contact details.</span>
                    )}
                  </div>
                </div>
                <div className="po-step-actions">
                  <span />
                  <button type="button" onClick={() => { if (validateStep(1)) setStep(1); }}>Next: Add Items</button>
                </div>
              </section>
            )}

            {step === 1 && (
              <section className="po-panel">
                <h2 className="po-panel-head">
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                    <path d="m3.3 7 8.7 5 8.7-5" /><path d="M12 22V12" />
                  </svg>
                  Add Items
                </h2>
                <div className="po-items-search">
                  <span className="po-box">
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="11" cy="11" r="8" /><path d="m21 21-4.34-4.34" />
                    </svg>
                    <input
                      type="search"
                      list="po-product-catalog"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addItem(); } }}
                      placeholder="Search product by name, SKU or barcode..."
                      aria-label="Search inventory"
                    />
                    <datalist id="po-product-catalog">
                      {products.map((product) => (
                        <option key={product.id} value={`${product.name} · ${product.sku}`}>
                          {product.barcode ? `Barcode ${product.barcode} · ` : ""}{product.unit}
                        </option>
                      ))}
                    </datalist>
                  </span>
                  <button type="button" onClick={addItem}><Plus aria-hidden="true" /> Add Item</button>
                </div>
                <div className="po-line po-line-head">
                  <div>#</div><div>Product</div><div>SKU / Barcode</div><div>Unit</div>
                  <div>Quantity *</div><div>Unit Price (₹) *</div><div>Total (₹)</div><div />
                </div>
                {items.length === 0 ? (
                  <p className="po-items-empty">No items added yet. Search inventory above and click Add Item.</p>
                ) : (
                  items.map((item, index) => (
                    <div className="po-line" key={item.productId}>
                      <div>{index + 1}</div>
                      <div title={item.productName}>{item.productName}</div>
                      <div title={`${item.sku}${item.barcode ? ` / ${item.barcode}` : ""}`}>
                        {item.sku}{item.barcode ? ` / ${item.barcode}` : ""}
                      </div>
                      <div>{item.unit}</div>
                      <div>
                        <input
                          type="number" min="1" step="1" value={item.quantity}
                          aria-label={`Quantity for ${item.productName}`}
                          onChange={(event) => updateLine(item.productId, "quantity", event.target.value)}
                        />
                      </div>
                      <div>
                        <input
                          type="number" min="0" step="0.01" value={item.unitPrice}
                          aria-label={`Unit price for ${item.productName}`}
                          onChange={(event) => updateLine(item.productId, "unitPrice", event.target.value)}
                        />
                      </div>
                      <div className="po-total">{money(item.quantity * item.unitPrice)}</div>
                      <div>
                        <button type="button" aria-label={`Remove ${item.productName}`} onClick={() => removeLine(item.productId)}>
                          <Trash2 aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
                <div className="po-step-actions">
                  <button type="button" onClick={() => setStep(0)}>Back</button>
                  <button type="button" onClick={() => { if (validateStep(2)) setStep(2); }}>Next: Terms &amp; Delivery</button>
                </div>
              </section>
            )}

            {step === 2 && (
              <section className="po-panel">
                <h2 className="po-panel-head"><Truck aria-hidden="true" /> Terms &amp; Delivery</h2>
                <div className="po-grid">
                  <label className="po-field">
                    <span>Payment Terms</span>
                    <span className="po-box">
                      <select value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)}>
                        {PAYMENT_TERMS.map((term) => <option key={term}>{term}</option>)}
                      </select>
                    </span>
                  </label>
                  <label className="po-field">
                    <span>Delivery Method</span>
                    <span className="po-box">
                      <select value={deliveryMethod} onChange={(event) => setDeliveryMethod(event.target.value)}>
                        {DELIVERY_METHODS.map((method) => <option key={method}>{method}</option>)}
                      </select>
                    </span>
                  </label>
                </div>
                <label className="po-field po-notes">
                  <span>Remarks / Notes</span>
                  <textarea rows={3} maxLength={300} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Add delivery instructions or notes..." />
                  <small className="po-field-counter">{notes.length}/300</small>
                </label>
                <div className="po-totals">
                  <div><span>Subtotal</span><strong>{money(totals.subTotal)}</strong></div>
                  <div><span>Tax (18% GST)</span><strong>{money(totals.taxAmount)}</strong></div>
                  <div><span>Total Amount</span><strong>{money(totals.totalAmount)}</strong></div>
                </div>
                <div className="po-step-actions">
                  <button type="button" onClick={() => setStep(1)}>Back</button>
                  <button type="button" onClick={() => { if (validateStep(3)) setStep(3); }}>Next: Review &amp; Create</button>
                </div>
              </section>
            )}

            {step === 3 && (
              <section className="po-panel">
                <h2 className="po-panel-head"><Check aria-hidden="true" /> Review &amp; Create</h2>
                <div className="po-review-grid">
                  <div><small>PO Number</small><strong>{poNumber}</strong></div>
                  <div><small>PO Date</small><strong>{poDate}</strong></div>
                  <div><small>Expected Delivery</small><strong>{expectedDate}</strong></div>
                  <div><small>Supplier</small><strong>{supplier}</strong></div>
                  <div><small>Billing Location</small><strong>{billingLocation}</strong></div>
                  <div><small>Status</small><strong>{status}</strong></div>
                  <div><small>Payment Terms</small><strong>{paymentTerms}</strong></div>
                  <div><small>Delivery Method</small><strong>{deliveryMethod}</strong></div>
                  <div><small>Line Items</small><strong>{items.length} product{items.length === 1 ? "" : "s"}</strong></div>
                </div>
                <div className="po-line po-line-head">
                  <div>#</div><div>Product</div><div>SKU / Barcode</div><div>Unit</div>
                  <div>Quantity</div><div>Unit Price (₹)</div><div>Total (₹)</div><div />
                </div>
                {items.map((item, index) => (
                  <div className="po-line" key={item.productId}>
                    <div>{index + 1}</div>
                    <div>{item.productName}</div>
                    <div>{item.sku}{item.barcode ? ` / ${item.barcode}` : ""}</div>
                    <div>{item.unit}</div>
                    <div>{item.quantity}</div>
                    <div>{money(item.unitPrice)}</div>
                    <div className="po-total">{money(item.quantity * item.unitPrice)}</div>
                    <div />
                  </div>
                ))}
                {notes && <p className="po-notes"><small>Notes: </small>{notes}</p>}
                <div className="po-totals">
                  <div><span>Subtotal</span><strong>{money(totals.subTotal)}</strong></div>
                  <div><span>Tax (18% GST)</span><strong>{money(totals.taxAmount)}</strong></div>
                  <div><span>Total Amount</span><strong>{money(totals.totalAmount)}</strong></div>
                </div>
                <div className="po-step-actions">
                  <button type="button" onClick={() => setStep(2)}>Back</button>
                  <span />
                </div>
              </section>
            )}

            {error && <p className="po-error" role="alert">{error}</p>}
          </form>
        </div>

        <footer className="po-modal-bottom">
          <button type="button" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="po-draft" onClick={() => void save(true)} disabled={saving}>
            Save as Draft
          </button>
          <button type="submit" form="po-form" className="po-submit" disabled={saving}>
            <Check aria-hidden="true" />
            {saving ? "Saving…" : "Create Purchase Order"}
          </button>
        </footer>
      </section>
    </div>
  );
}
