"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CreditCard,
  Eye,
  Package,
  Receipt,
  Scissors,
  Smartphone,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/auth-client";
import { useServicesStore } from "@/store/servicesStore";
import { useAddonsStore } from "@/store/addonsStore";
import { useConfirmStore } from "@/store/confirmStore";
import "../../styles/billing-header.css";
import "../../styles/billing-pos.css";

type CustomerType = "women" | "men" | "child";
type PaymentMethod = "cash" | "card" | "upi";

interface BillItem {
  type: "service" | "addon";
  itemId: string | null;
  name: string;
  price: number;
  quantity: number;
}

interface ApiBill {
  id: string;
  customerName: string | null;
  customerPhone: string | null;
  date: string;
  customerType: CustomerType;
  paymentMethod: PaymentMethod;
  subtotal: number;
  discount: number;
  total: number;
  notes: string | null;
  createdAt: string;
  items: BillItem[];
}

const CUSTOMER_TYPES: Array<{ value: CustomerType; label: string }> = [
  { value: "women", label: "Women" },
  { value: "men", label: "Men" },
  { value: "child", label: "Child" },
];

const PAYMENT_METHODS: Array<{ value: PaymentMethod; label: string; icon: typeof Wallet }> = [
  { value: "cash", label: "Cash", icon: Wallet },
  { value: "card", label: "Card", icon: CreditCard },
  { value: "upi", label: "UPI", icon: Smartphone },
];

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  card: "Card",
  upi: "UPI",
};

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function shortDate(date: string): string {
  return new Date(`${date}T12:00:00`)
    .toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function itemsSummary(items: BillItem[]): string {
  return items.map((item) => `${item.name}${item.quantity > 1 ? ` × ${item.quantity}` : ""}`).join(" + ");
}

function BillingPosPage() {
  const [bills, setBills] = useState<ApiBill[]>([]);
  const [loading, setLoading] = useState(true);
  const services = useServicesStore((store) => store.services);
  const fetchServices = useServicesStore((store) => store.fetchServices);
  const addons = useAddonsStore((store) => store.addons);
  const fetchAddons = useAddonsStore((store) => store.fetchAddons);
  const confirmDialog = useConfirmStore((store) => store.confirm);

  // Create-bill form state.
  const [customerType, setCustomerType] = useState<CustomerType>("women");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [billDate, setBillDate] = useState(todayIso);
  const [serviceQtys, setServiceQtys] = useState<Record<string, number>>({});
  const [addonQtys, setAddonQtys] = useState<Record<string, number>>({});
  const [discount, setDiscount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const [viewing, setViewing] = useState<ApiBill | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  // Services + add-ons catalogs load once (named function + direct call —
  // inline `void (async …)()` effects are dropped from client bundles).
  useEffect(() => {
    void fetchServices();
    void fetchAddons();
  }, [fetchServices, fetchAddons]);

  // All bills (newest first).
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const data = await apiFetch<{ bills: ApiBill[] }>("/api/v1/bills");
        if (active) setBills(data.bills);
      } catch {
        if (active) showToast("Could not load bills.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  // Close the view modal / toasts.
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);
  useEffect(() => {
    if (!viewing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setViewing(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [viewing]);

  const activeServices = useMemo(() => services.filter((service) => service.isActive), [services]);
  const activeAddons = useMemo(() => addons.filter((addon) => addon.isActive), [addons]);

  /** Price of one service for the chosen customer type (category, else base). */
  function servicePrice(price: number, categoryPrices: Record<string, number>): number {
    const category = categoryPrices?.[customerType];
    return typeof category === "number" && category >= 0 ? category : price;
  }

  const selectedServices = useMemo(
    () => activeServices.filter((service) => (serviceQtys[service.id] ?? 0) > 0),
    [activeServices, serviceQtys],
  );
  const selectedAddons = useMemo(
    () => activeAddons.filter((addon) => (addonQtys[addon.id] ?? 0) > 0),
    [activeAddons, addonQtys],
  );

  const subtotal = useMemo(() => {
    // Inline so the memo depends only on customerType, not the closure.
    const priceFor = (base: number, categoryPrices: Record<string, number>) => {
      const category = categoryPrices?.[customerType];
      return typeof category === "number" && category >= 0 ? category : base;
    };
    const servicesTotal = selectedServices.reduce(
      (sum, service) => sum + priceFor(service.price, service.categoryPrices) * (serviceQtys[service.id] ?? 0),
      0,
    );
    const addonsTotal = selectedAddons.reduce(
      (sum, addon) => sum + addon.price * (addonQtys[addon.id] ?? 0),
      0,
    );
    return servicesTotal + addonsTotal;
  }, [selectedServices, selectedAddons, serviceQtys, addonQtys, customerType]);

  const discountAmount = useMemo(() => {
    const value = Number(discount);
    return Number.isFinite(value) && value > 0 ? Math.min(value, subtotal) : 0;
  }, [discount, subtotal]);

  const total = Math.max(subtotal - discountAmount, 0);
  const canSave = selectedServices.length + selectedAddons.length > 0 && !saving;

  function toggleQuantity(
    setter: React.Dispatch<React.SetStateAction<Record<string, number>>>,
    id: string,
  ) {
    setter((prev) => {
      const next = { ...prev };
      if ((next[id] ?? 0) > 0) delete next[id];
      else next[id] = 1;
      return next;
    });
  }

  function stepQuantity(
    setter: React.Dispatch<React.SetStateAction<Record<string, number>>>,
    id: string,
    delta: number,
  ) {
    setter((prev) => ({ ...prev, [id]: Math.max(0, Math.min(20, (prev[id] ?? 0) + delta)) }));
  }

  async function reload() {
    try {
      const data = await apiFetch<{ bills: ApiBill[] }>("/api/v1/bills");
      setBills(data.bills);
    } catch {
      // keep the current list if the refresh fails
    }
  }

  async function saveBill() {
    if (!canSave) return;
    setSaving(true);
    try {
      await apiFetch("/api/v1/bills", {
        method: "POST",
        body: JSON.stringify({
          customerType,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          billDate,
          paymentMethod,
          discount: discountAmount,
          services: selectedServices.map((service) => ({ id: service.id, quantity: serviceQtys[service.id] ?? 1 })),
          addons: selectedAddons.map((addon) => ({ id: addon.id, quantity: addonQtys[addon.id] ?? 1 })),
          notes: notes.trim(),
        }),
      });
      // Reset the form for the next bill.
      setCustomerName("");
      setCustomerPhone("");
      setServiceQtys({});
      setAddonQtys({});
      setDiscount("");
      setNotes("");
      setPaymentMethod("cash");
      await reload();
      showToast("Bill saved. Payment is collected at the salon.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save the bill.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(bill: ApiBill) {
    const confirmed = await confirmDialog({
      title: "Delete bill?",
      message: `Bill #${bill.id}${bill.customerName ? ` (${bill.customerName})` : ""} will be permanently removed.`,
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/v1/bills/${bill.id}`, { method: "DELETE" });
      if (viewing?.id === bill.id) setViewing(null);
      await reload();
      showToast("Bill deleted.");
    } catch {
      showToast("Could not delete the bill.");
    }
  }

  return (
    <div className="billing-page">
      <section className="billing-page-head">
        <div>
          <h1>Billing</h1>
          <p>Create bills and keep a record of every sale. Payments are collected at the salon — nothing is charged here.</p>
        </div>
      </section>

      {/* --------------------------------------------------------------- */}
      {/* Create new bill                                                   */}
      {/* --------------------------------------------------------------- */}
      <section className="bp-card">
        <header className="bp-card-head"><h2><Receipt aria-hidden="true" /> Create New Bill</h2></header>

        <div className="bp-form-grid">
          <div className="bp-items-col">
            <div className="bp-field">
              <span>Customer type</span>
              <div className="bp-chips" role="radiogroup" aria-label="Customer type">
                {CUSTOMER_TYPES.map((type) => (
                  <button
                    key={type.value}
                    type="button"
                    role="radio"
                    aria-checked={customerType === type.value}
                    className={`bp-chip ${customerType === type.value ? "active" : ""}`}
                    onClick={() => setCustomerType(type.value)}
                  >
                    {type.label}
                  </button>
                ))}
              </div>
              <small className="bp-hint">Service prices adjust for Women, Men or Child.</small>
            </div>

            <div className="bp-items-section">
              <h3><Scissors aria-hidden="true" /> Services</h3>
              <div className="bp-items">
                {activeServices.length === 0 && <p className="bp-empty">No services available yet.</p>}
                {activeServices.map((service) => {
                  const qty = serviceQtys[service.id] ?? 0;
                  const selected = qty > 0;
                  return (
                    <div key={service.id} className={`bp-item ${selected ? "selected" : ""}`}>
                      <label className="bp-item-main">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleQuantity(setServiceQtys, service.id)}
                        />
                        <span>
                          <strong>{service.name}</strong>
                          <small>{service.durationMinutes} min · {money(servicePrice(service.price, service.categoryPrices))}</small>
                        </span>
                      </label>
                      {selected && (
                        <div className="bp-qty">
                          <button type="button" aria-label={`Decrease ${service.name}`} onClick={() => stepQuantity(setServiceQtys, service.id, -1)}>−</button>
                          <span>{qty}</span>
                          <button type="button" aria-label={`Increase ${service.name}`} onClick={() => stepQuantity(setServiceQtys, service.id, 1)}>+</button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bp-items-section">
              <h3><Package aria-hidden="true" /> Add-ons</h3>
              <div className="bp-items">
                {activeAddons.length === 0 && <p className="bp-empty">No add-ons available yet.</p>}
                {activeAddons.map((addon) => {
                  const qty = addonQtys[addon.id] ?? 0;
                  const selected = qty > 0;
                  return (
                    <div key={addon.id} className={`bp-item ${selected ? "selected" : ""}`}>
                      <label className="bp-item-main">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleQuantity(setAddonQtys, addon.id)}
                        />
                        <span>
                          <strong>{addon.name}</strong>
                          <small>{addon.durationMinutes} min · {money(addon.price)}</small>
                        </span>
                      </label>
                      {selected && (
                        <div className="bp-qty">
                          <button type="button" aria-label={`Decrease ${addon.name}`} onClick={() => stepQuantity(setAddonQtys, addon.id, -1)}>−</button>
                          <span>{qty}</span>
                          <button type="button" aria-label={`Increase ${addon.name}`} onClick={() => stepQuantity(setAddonQtys, addon.id, 1)}>+</button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="bp-details-col">
            <div className="bp-grid">
              <label className="bp-field">
                <span>Customer name (optional)</span>
                <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Walk-in customer" />
              </label>
              <label className="bp-field">
                <span>Phone (optional)</span>
                <input type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="+91 98765 43210" />
              </label>
            </div>
            <div className="bp-grid">
              <label className="bp-field">
                <span>Bill date</span>
                <input type="date" value={billDate} onChange={(e) => e.target.value && setBillDate(e.target.value)} />
              </label>
              <label className="bp-field">
                <span>Discount (₹)</span>
                <input type="number" min="0" step="1" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
              </label>
            </div>

            <div className="bp-field">
              <span>Payment method</span>
              <div className="bp-chips" role="radiogroup" aria-label="Payment method">
                {PAYMENT_METHODS.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={paymentMethod === value}
                    className={`bp-chip ${paymentMethod === value ? "active" : ""}`}
                    onClick={() => setPaymentMethod(value)}
                  >
                    <Icon aria-hidden="true" /> {label}
                  </button>
                ))}
              </div>
              <small className="bp-hint">Record only — no payment is processed on the platform.</small>
            </div>

            <label className="bp-field">
              <span>Notes (optional)</span>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Any remarks about this bill…" />
            </label>

            <div className="bp-totals">
              <div className="bp-total-row"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
              <div className="bp-total-row"><span>Discount</span><strong>−{money(discountAmount)}</strong></div>
              <div className="bp-total-row bp-grand"><span>Total</span><strong>{money(total)}</strong></div>
            </div>

            <button type="button" className="bp-save" onClick={saveBill} disabled={!canSave}>
              <Receipt aria-hidden="true" /> {saving ? "Saving…" : "Save Bill"}
            </button>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------------- */}
      {/* All bills                                                        */}
      {/* --------------------------------------------------------------- */}
      <section className="bp-card">
        <header className="bp-card-head">
          <h2>All Bills <small>({bills.length})</small></h2>
        </header>
        <div className="bp-table-wrap">
          <table className="bp-table">
            <thead>
              <tr>
                <th>Bill</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Type</th>
                <th>Items</th>
                <th>Payment</th>
                <th>Total</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {bills.map((bill) => (
                <tr key={bill.id} onClick={() => setViewing(bill)}>
                  <td className="bp-bill-no">#{bill.id}</td>
                  <td>{shortDate(bill.date)}</td>
                  <td>
                    {bill.customerName || bill.customerPhone ? (
                      <span className="bp-customer">
                        <b>{bill.customerName || "—"}</b>
                        {bill.customerPhone && <small>{bill.customerPhone}</small>}
                      </span>
                    ) : "—"}
                  </td>
                  <td className="bp-capitalize">{bill.customerType}</td>
                  <td className="bp-items-cell" title={itemsSummary(bill.items)}>{itemsSummary(bill.items)}</td>
                  <td><span className={`bp-pay ${bill.paymentMethod}`}>{PAYMENT_LABELS[bill.paymentMethod]}</span></td>
                  <td className="bp-amount">
                    {money(bill.total)}
                    {bill.discount > 0 && <small> (−{money(bill.discount)})</small>}
                  </td>
                  <td className="bp-actions" onClick={(e) => e.stopPropagation()}>
                    <button type="button" aria-label={`View bill #${bill.id}`} onClick={() => setViewing(bill)}><Eye aria-hidden="true" /></button>
                    <button type="button" className="danger" aria-label={`Delete bill #${bill.id}`} onClick={() => handleDelete(bill)}><Trash2 aria-hidden="true" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {loading && <div className="bp-empty-block">Loading bills…</div>}
          {!loading && bills.length === 0 && <div className="bp-empty-block">No bills yet. Create the first one above.</div>}
        </div>
      </section>

      {/* --------------------------------------------------------------- */}
      {/* View bill modal                                                  */}
      {/* --------------------------------------------------------------- */}
      {viewing && (
        <div className="bp-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setViewing(null); }}>
          <div className="bp-modal" role="dialog" aria-modal="true" aria-labelledby="bp-modal-title">
            <header className="bp-modal-head">
              <h2 id="bp-modal-title">Bill #{viewing.id}</h2>
              <button type="button" aria-label="Close" onClick={() => setViewing(null)}><X aria-hidden="true" /></button>
            </header>
            <div className="bp-modal-body">
              <div className="bp-modal-meta">
                <div><span>Date</span><strong>{shortDate(viewing.date)}</strong></div>
                <div><span>Customer</span><strong>{viewing.customerName || "Walk-in"}{viewing.customerPhone ? ` · ${viewing.customerPhone}` : ""}</strong></div>
                <div><span>Type</span><strong className="bp-capitalize">{viewing.customerType}</strong></div>
                <div><span>Payment</span><strong>{PAYMENT_LABELS[viewing.paymentMethod]}</strong></div>
              </div>

              <table className="bp-modal-items">
                <thead><tr><th>Item</th><th>Price</th><th>Qty</th><th>Amount</th></tr></thead>
                <tbody>
                  {viewing.items.map((item, index) => (
                    <tr key={index}>
                      <td>
                        {item.name}
                        <small className="bp-item-type">{item.type === "addon" ? "Add-on" : "Service"}</small>
                      </td>
                      <td>{money(item.price)}</td>
                      <td>{item.quantity}</td>
                      <td>{money(item.price * item.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="bp-totals bp-modal-totals">
                <div className="bp-total-row"><span>Subtotal</span><strong>{money(viewing.subtotal)}</strong></div>
                <div className="bp-total-row"><span>Discount</span><strong>−{money(viewing.discount)}</strong></div>
                <div className="bp-total-row bp-grand"><span>Total</span><strong>{money(viewing.total)}</strong></div>
              </div>

              {viewing.notes && (
                <div className="bp-modal-notes">
                  <span>Notes</span>
                  <p>{viewing.notes}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {toast && <div className="bp-toast" role="status">{toast}</div>}
    </div>
  );
}

export default BillingPosPage;