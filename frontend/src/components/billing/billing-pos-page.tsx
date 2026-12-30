"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Clock,
  CreditCard,
  Eye,
  Gift,
  Package,
  Printer,
  Receipt,
  Scissors,
  Smartphone,
  Tag,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { apiFetch, ApiRequestError } from "@/lib/auth-client";
import ReceiptView from "./receipt-view";
import { useServicesStore } from "@/store/servicesStore";
import { useAddonsStore } from "@/store/addonsStore";
import { useConfirmStore } from "@/store/confirmStore";
import "../../styles/billing-header.css";
import "../../styles/billing-pos.css";

type CustomerType = "women" | "men" | "child";
type PaymentMethod = "cash" | "card" | "upi";

interface BillItem {
  type: "service" | "addon" | "offer" | "package";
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
  queueNumber: number | null;
  receiptNumber: string | null;
  status: "draft" | "final";
  createdAt: string;
  items: BillItem[];
}

interface ApiOffer {
  id: string;
  code: string;
  name: string;
  offerType: string;
  offerValue: string;
  benefitType: string;
  benefitValue: number;
  serviceCategory: string;
  applyToAllServices: boolean;
}

interface ApiPackage {
  id: string;
  name: string;
  packageCode: string;
  price: number;
  items: Array<{ serviceId: string; name: string; sessions: number }>;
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

function heldAt(createdAt: string): string {
  return new Date(createdAt).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function BillingPosPage() {
  const [bills, setBills] = useState<ApiBill[]>([]);
  const [holds, setHolds] = useState<ApiBill[]>([]);
  const [offers, setOffers] = useState<ApiOffer[]>([]);
  const [packages, setPackages] = useState<ApiPackage[]>([]);
  const [selectedOffers, setSelectedOffers] = useState<Record<string, number>>({});
  const [selectedPackages, setSelectedPackages] = useState<Record<string, number>>({});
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
  const [queueNumber, setQueueNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [holding, setHolding] = useState(false);
  // Id of the held bill currently loaded into the form (null = new bill).
  const [editingHoldId, setEditingHoldId] = useState<string | null>(null);

  const [viewing, setViewing] = useState<ApiBill | null>(null);
  const [receiptBillId, setReceiptBillId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const BILLS_PER_PAGE = 10;
  const [billsPage, setBillsPage] = useState(1);
  // Active tab comes from the URL, not local state.
  const pathname = usePathname();
  const billingTab: "create" | "all" =
    pathname === "/billing/all-bills" ? "all" : "create";
  // Active item-category tab within the create-bill form.
  const [itemTab, setItemTab] = useState<"services" | "addons" | "bundles" | "offers">("services");

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  // Services + add-ons catalogs load once
  useEffect(() => {
    void fetchServices();
    void fetchAddons();
  }, [fetchServices, fetchAddons]);

  // Final bills + held bills + offers + packages
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [billsData, holdsData, offersData, packagesData] = await Promise.all([
          apiFetch<{ bills: ApiBill[] }>("/api/v1/bills"),
          apiFetch<{ holds: ApiBill[] }>("/api/v1/bills/holds"),
          apiFetch<{ offers: ApiOffer[] }>("/api/v1/offers"),
          apiFetch<{ packages: ApiPackage[] }>("/api/v1/packages"),
        ]);
        if (active) {
          setBills(billsData.bills);
          setHolds(holdsData.holds);
          setOffers(offersData.offers);
          setPackages(packagesData.packages);
        }
      } catch {
        if (active) showToast("Could not load bills.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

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

  const totalPages = Math.max(1, Math.ceil(bills.length / BILLS_PER_PAGE));
  const paginatedBills = bills.slice((billsPage - 1) * BILLS_PER_PAGE, billsPage * BILLS_PER_PAGE);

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

  function toggleOffer(id: string) {
    setSelectedOffers((prev) => {
      const next = { ...prev };
      if ((next[id] ?? 0) > 0) delete next[id];
      else next[id] = 1;
      return next;
    });
  }

  function togglePackage(id: string) {
    setSelectedPackages((prev) => {
      const next = { ...prev };
      if ((next[id] ?? 0) > 0) delete next[id];
      else next[id] = 1;
      return next;
    });
  }

  async function reload() {
    try {
      const [billsData, holdsData, offersData, packagesData] = await Promise.all([
        apiFetch<{ bills: ApiBill[] }>("/api/v1/bills"),
        apiFetch<{ holds: ApiBill[] }>("/api/v1/bills/holds"),
        apiFetch<{ offers: ApiOffer[] }>("/api/v1/offers"),
        apiFetch<{ packages: ApiPackage[] }>("/api/v1/packages"),
      ]);
      setBills(billsData.bills);
      setHolds(holdsData.holds);
      setOffers(offersData.offers);
      setPackages(packagesData.packages);
    } catch {
      // keep the current lists if the refresh fails
    }
  }

  /** The bill payload shared by Save, Hold and Update-hold. */
  function buildPayload() {
    return {
      customerType,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      billDate,
      paymentMethod,
      discount: discountAmount,
      services: selectedServices.map((service) => ({ id: service.id, quantity: serviceQtys[service.id] ?? 1 })),
      addons: selectedAddons.map((addon) => ({ id: addon.id, quantity: addonQtys[addon.id] ?? 1 })),
      offers: Object.entries(selectedOffers).map(([id, qty]) => ({ id, quantity: qty })),
      packages: Object.entries(selectedPackages).map(([id, qty]) => ({ id, quantity: qty })),
      notes: notes.trim(),
      queueNumber: queueNumber.trim() || undefined,
    };
  }

  function resetForm() {
    setCustomerName("");
    setCustomerPhone("");
    setServiceQtys({});
    setAddonQtys({});
    setDiscount("");
    setNotes("");
    setQueueNumber("");
    setPaymentMethod("cash");
    setEditingHoldId(null);
  }

  /** Hold the current form on the server. */
  async function holdBill() {
    if (!canSave || holding) return;
    setHolding(true);
    try {
      if (editingHoldId) {
        await apiFetch(`/api/v1/bills/holds/${editingHoldId}`, {
          method: "PUT",
          body: JSON.stringify(buildPayload()),
        });
        showToast("Held bill updated.");
      } else {
        await apiFetch("/api/v1/bills/holds", {
          method: "POST",
          body: JSON.stringify(buildPayload()),
        });
        resetForm();
        showToast("Bill held. Resume it any time from Held Bills.");
      }
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not hold the bill.");
    } finally {
      setHolding(false);
    }
  }

  async function saveBill() {
    if (!canSave) return;
    setSaving(true);
    try {
      if (editingHoldId) {
        await apiFetch(`/api/v1/bills/${editingHoldId}/finalize`, {
          method: "POST",
          body: JSON.stringify(buildPayload()),
        });
      } else {
        await apiFetch("/api/v1/bills", {
          method: "POST",
          body: JSON.stringify(buildPayload()),
        });
      }
      resetForm();
      await reload();
      showToast("Bill saved. Payment is collected at the salon.");
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 409) {
        resetForm();
        await reload();
        showToast("This bill was already saved.");
      } else {
        showToast(err instanceof Error ? err.message : "Could not save the bill.");
      }
    } finally {
      setSaving(false);
    }
  }

  /**
   * Load a held bill into the form.
   */
  function resumeHold(hold: ApiBill) {
    const serviceQtysNext: Record<string, number> = {};
    const addonQtysNext: Record<string, number> = {};
    let unavailable = 0;
    for (const item of hold.items) {
      const target = item.type === "service" ? serviceQtysNext : addonQtysNext;
      const catalog = item.type === "service" ? activeServices : activeAddons;
      if (item.itemId && catalog.some((entry) => entry.id === item.itemId)) {
        target[item.itemId] = item.quantity;
      } else {
        unavailable += 1;
      }
    }
    setCustomerType(hold.customerType);
    setCustomerName(hold.customerName ?? "");
    setCustomerPhone(hold.customerPhone ?? "");
    setBillDate(hold.date);
    setServiceQtys(serviceQtysNext);
    setAddonQtys(addonQtysNext);
    setDiscount(hold.discount > 0 ? String(hold.discount) : "");
    setPaymentMethod(hold.paymentMethod);
    setNotes(hold.notes ?? "");
    setQueueNumber(hold.queueNumber ? String(hold.queueNumber) : "");
    setEditingHoldId(hold.id);
    if (unavailable > 0) {
      showToast(`${unavailable} item(s) from this hold are no longer available — re-select them before saving.`);
    } else {
      showToast(`Held bill #${hold.id} loaded. Save Bill to finish it.`);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function discardHold(hold: ApiBill) {
    const confirmed = await confirmDialog({
      title: "Discard held bill?",
      message: `Held bill #${hold.id}${hold.customerName ? ` (${hold.customerName})` : ""} will be removed. This cannot be undone.`,
      confirmLabel: "Discard",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/v1/bills/${hold.id}`, { method: "DELETE" });
      if (editingHoldId === hold.id) resetForm();
      await reload();
      showToast("Held bill discarded.");
    } catch {
      showToast("Could not discard the held bill.");
    }
  }

  return (
    <div className="billing-page">
      <section className="billing-page-head">
        <div>
          <h1>Billing</h1>
          <p>Create bills and keep a record of every sale. Payments are collected at the salon — nothing is charged here.</p>
        </div>
        <nav className="bp-tab-bar" aria-label="Billing views">
          <Link
            href="/billing/new"
            className={`bp-tab ${billingTab === "create" ? "active" : ""}`}
          >
            <Receipt aria-hidden="true" /> Create New Bill
          </Link>
          <Link
            href="/billing/all-bills"
            className={`bp-tab ${billingTab === "all" ? "active" : ""}`}
          >
            <Eye aria-hidden="true" /> All Bills
          </Link>
        </nav>
      </section>

      {/* --------------------------------------------------------------- */}
      {/* Create new bill                                                   */}
      {/* --------------------------------------------------------------- */}
      {billingTab === "create" && (
        <section className="bp-card">
          <header className="bp-card-head">
            <h2>{editingHoldId ? `Held Bill #${editingHoldId}` : "Create New Bill"}</h2>
          </header>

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

              {/* Item-category tabs --------------------------------------------------------------- */}
              <div className="bp-item-tabs" role="tablist" aria-label="Item category">
                <button
                  type="button"
                  role="tab"
                  aria-selected={itemTab === "services"}
                  className={`bp-item-tab ${itemTab === "services" ? "active" : ""}`}
                  onClick={() => setItemTab("services")}
                >
                  <Scissors aria-hidden="true" /> Services
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={itemTab === "addons"}
                  className={`bp-item-tab ${itemTab === "addons" ? "active" : ""}`}
                  onClick={() => setItemTab("addons")}
                >
                  <Gift aria-hidden="true" /> Add-ons
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={itemTab === "bundles"}
                  className={`bp-item-tab ${itemTab === "bundles" ? "active" : ""}`}
                  onClick={() => setItemTab("bundles")}
                >
                  <Package aria-hidden="true" /> Service Bundles
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={itemTab === "offers"}
                  className={`bp-item-tab ${itemTab === "offers" ? "active" : ""}`}
                  onClick={() => setItemTab("offers")}
                >
                  <Tag aria-hidden="true" /> Offers
                </button>
              </div>

              {itemTab === "services" && (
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
              )}

              {itemTab === "addons" && (
                <div className="bp-items-section">
                  <h3><Gift aria-hidden="true" /> Add-ons</h3>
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
              )}

              {itemTab === "bundles" && (
                <div className="bp-items-section">
                  <h3><Package aria-hidden="true" /> Service Bundles</h3>
                  <div className="bp-items">
                    {packages.length === 0 && <p className="bp-empty">No service bundles yet.</p>}
                    {packages.map((pkg) => {
                      const qty = selectedPackages[pkg.id] ?? 0;
                      const selected = qty > 0;
                      return (
                        <div key={pkg.id} className={`bp-item ${selected ? "selected" : ""}`}>
                          <label className="bp-item-main">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => togglePackage(pkg.id)}
                            />
                            <span>
                              <strong>{pkg.name}</strong>
                              <small>{pkg.packageCode} · {pkg.items.length} services · {money(pkg.price)}</small>
                            </span>
                          </label>
                          {selected && (
                            <div className="bp-qty">
                              <button type="button" aria-label={`Decrease ${pkg.name}`} onClick={() => {
                                setSelectedPackages((prev) => {
                                  const n = { ...prev };
                                  n[pkg.id] = Math.max(1, (n[pkg.id] ?? 1) - 1);
                                  if (n[pkg.id] <= 0) delete n[pkg.id];
                                  return n;
                                });
                              }}>−</button>
                              <span>{qty}</span>
                              <button type="button" aria-label={`Increase ${pkg.name}`} onClick={() => {
                                setSelectedPackages((prev) => {
                                  const n = { ...prev };
                                  n[pkg.id] = Math.min(20, (n[pkg.id] ?? 0) + 1);
                                  return n;
                                });
                              }}>+</button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {itemTab === "offers" && (
                <div className="bp-items-section">
                  <h3><Tag aria-hidden="true" /> Offers</h3>
                  <div className="bp-items">
                    {offers.length === 0 && <p className="bp-empty">No active offers yet.</p>}
                    {offers.map((offer) => {
                      const qty = selectedOffers[offer.id] ?? 0;
                      const selected = qty > 0;
                      return (
                        <div key={offer.id} className={`bp-item ${selected ? "selected" : ""}`}>
                          <label className="bp-item-main">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => toggleOffer(offer.id)}
                            />
                            <span>
                              <strong>{offer.name}</strong>
                              <small>{offer.code} · {offer.benefitType} {offer.benefitValue}</small>
                            </span>
                          </label>
                          {selected && (
                            <div className="bp-qty">
                              <button type="button" aria-label={`Decrease ${offer.name}`} onClick={() => {
                                setSelectedOffers((prev) => {
                                  const n = { ...prev };
                                  n[offer.id] = Math.max(1, (n[offer.id] ?? 1) - 1);
                                  if (n[offer.id] <= 0) delete n[offer.id];
                                  return n;
                                });
                              }}>−</button>
                              <span>{qty}</span>
                              <button type="button" aria-label={`Increase ${offer.name}`} onClick={() => {
                                setSelectedOffers((prev) => {
                                  const n = { ...prev };
                                  n[offer.id] = Math.min(20, (n[offer.id] ?? 0) + 1);
                                  return n;
                                });
                              }}>+</button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="bp-details-col">
              {editingHoldId && (
                <div className="bp-edit-banner" role="status">
                  <span>Editing held bill #{editingHoldId}. Save Bill finishes it; Hold updates the hold.</span>
                  <button type="button" onClick={resetForm}>New bill</button>
                </div>
              )}
              <div className="bp-grid">
                <label className="bp-field">
                  <span>Customer name (optional)</span>
                  <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Walk-in customer" />
                </label>
                <label className="bp-field">
                  <span>Phone (optional)</span>
                  <input type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="+91 98765 43210" />
                </label>
                <label className="bp-field">
                  <span>Queue number (optional)</span>
                  <input type="number" min="1" value={queueNumber} onChange={(e) => setQueueNumber(e.target.value)} placeholder="1" />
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

              <div className="bp-save-row">
                <button
                  type="button"
                  className="bp-hold"
                  onClick={holdBill}
                  disabled={!canSave || holding}
                >
                  <Clock aria-hidden="true" />{" "}
                  {holding ? "Holding…" : editingHoldId ? "Update Hold" : "Hold Bill"}
                </button>
                <button type="button" className="bp-save" onClick={saveBill} disabled={!canSave}>
                  <Receipt aria-hidden="true" /> {saving ? "Saving…" : "Save Bill"}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* --------------------------------------------------------------- */}
      {/* Held bills (drafts) — resume or discard                           */}
      {/* --------------------------------------------------------------- */}
      {billingTab === "create" && holds.length > 0 && (
        <section className="bp-card">
          <header className="bp-card-head">
            <h2><Clock aria-hidden="true" /> Held Bills <small>({holds.length})</small></h2>
          </header>
          <div className="bp-table-wrap">
            <table className="bp-table bp-holds-table">
              <thead>
                <tr>
                  <th>Bill</th>
                  <th>Customer</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Queue</th>
                  <th>Held at</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {holds.map((hold) => (
                  <tr
                    key={hold.id}
                    className={editingHoldId === hold.id ? "bp-row-editing" : undefined}
                  >
                    <td className="bp-bill-no">#{hold.id}</td>
                    <td>
                      {hold.customerName || hold.customerPhone ? (
                        <span className="bp-customer">
                          <b>{hold.customerName || "—"}</b>
                          {hold.customerPhone && <small>{hold.customerPhone}</small>}
                        </span>
                      ) : "—"}
                    </td>
                    <td className="bp-items-cell" title={itemsSummary(hold.items)}>{itemsSummary(hold.items)}</td>
                    <td className="bp-amount">
                      {money(hold.total)}
                      {hold.discount > 0 && <small> (−{money(hold.discount)})</small>}
                    </td>
                    <td>{hold.queueNumber != null ? `#${hold.queueNumber}` : "—"}</td>
                    <td>{heldAt(hold.createdAt)}</td>
                    <td className="bp-actions">
                      <button
                        type="button"
                        className="bp-resume"
                        disabled={editingHoldId === hold.id}
                        onClick={() => resumeHold(hold)}
                      >
                        {editingHoldId === hold.id ? "Editing…" : "Resume"}
                      </button>
                      <button type="button" className="danger" aria-label={`Discard held bill #${hold.id}`} onClick={() => discardHold(hold)}>
                        <Trash2 aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* --------------------------------------------------------------- */}
      {/* All bills                                                        */}
      {/* --------------------------------------------------------------- */}
      {billingTab === "all" && (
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
                {paginatedBills.map((bill) => (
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {loading && <SkeletonLoader variant="table" label="Loading bills" rows={5} />}
            {!loading && bills.length === 0 && <div className="bp-empty-block">No bills yet. Create the first one above.</div>}
            {bills.length > BILLS_PER_PAGE && (
              <div className="bp-pagination">
                <button
                  type="button"
                  onClick={() => setBillsPage(p => Math.max(1, p - 1))}
                  disabled={billsPage === 1}
                  className="bp-pagination-btn"
                >
                  ← Prev
                </button>
                <span className="bp-pagination-info">
                  Page {billsPage} of {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setBillsPage(p => Math.min(totalPages, p + 1))}
                  disabled={billsPage === totalPages}
                  className="bp-pagination-btn"
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* --------------------------------------------------------------- */}
      {/* View bill modal                                                  */}
      {/* --------------------------------------------------------------- */}
      {viewing && (
        <div className="bp-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setViewing(null); }}>
          <div className="bp-modal" role="dialog" aria-modal="true" aria-labelledby="bp-modal-title">
            <header className="bp-modal-head">
              <h2 id="bp-modal-title">Bill #{viewing.receiptNumber || viewing.id}</h2>
              <div className="receipt-toolbar">
                {viewing.status === "final" && (
                  <button type="button" onClick={() => setReceiptBillId(viewing.id)}>
                    <Printer width={16} height={16} aria-hidden="true" /> Receipt
                  </button>
                )}
                <button type="button" aria-label="Close" onClick={() => setViewing(null)}><X aria-hidden="true" /></button>
              </div>
            </header>
            <div className="bp-modal-body">
              <div className="bp-modal-meta">
                {viewing.receiptNumber && (
                  <div><span>Receipt</span><strong>{viewing.receiptNumber}</strong></div>
                )}
                <div><span>Date</span><strong>{shortDate(viewing.date)}</strong></div>
                <div><span>Customer</span><strong>{viewing.customerName || "Walk-in"}{viewing.customerPhone ? ` · ${viewing.customerPhone}` : ""}</strong></div>
                <div><span>Type</span><strong className="bp-capitalize">{viewing.customerType}</strong></div>
                <div><span>Payment</span><strong>{PAYMENT_LABELS[viewing.paymentMethod]}</strong></div>
                {viewing.queueNumber != null && (
                  <div><span>Queue</span><strong>#{viewing.queueNumber}</strong></div>
                )}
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

      {receiptBillId && (
        <ReceiptView billId={receiptBillId} onClose={() => setReceiptBillId(null)} />
      )}

      {toast && <div className="bp-toast" role="status">{toast}</div>}
    </div>
  );
}

export default BillingPosPage;
