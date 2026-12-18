"use client";

import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  CreditCard,
  FileText,
  Layers,
  Mail,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  Scissors,
  Search,
  ShoppingBag,
  Star,
  Trash2,
  UserRound,
  X,
  Package,
  type LucideIcon,
} from "lucide-react";
import { createPortal } from "react-dom";
import "../../styles/billing-invoices.css";

interface Customer {
  id: number;
  name: string;
  phone: string;
  visits: number;
  lastVisit: string;
  loyaltyPoints: number;
}

interface Staff {
  id: number;
  name: string;
}

interface CatalogItem {
  id: number;
  label: string;
  price: number;
  type: "Service" | "Product" | "Package";
}

interface InvoiceLine {
  itemId: number;
  quantity: number;
  discount: number;
  tax: number;
}

interface InvoiceFormData {
  customerId: number | null;
  invoiceDate: string;
  dueDate: string;
  staffId: number | null;
  invoiceType: string;
  lines: InvoiceLine[];
  notes: string;
  paymentMethod: number;
  notifyCustomer: boolean;
  deliveryChannels: { email: boolean; whatsapp: boolean };
}

const CUSTOMERS: Customer[] = [
  { id: 0, name: "Megha Desai", phone: "+91 98765 43210", visits: 12, lastVisit: "10 Dec 2026", loyaltyPoints: 1250 },
  { id: 1, name: "Rohan Mehta", phone: "+91 98765 43211", visits: 8, lastVisit: "05 Dec 2026", loyaltyPoints: 850 },
  { id: 2, name: "Anjali Gupta", phone: "+91 98765 43212", visits: 15, lastVisit: "08 Dec 2026", loyaltyPoints: 2100 },
  { id: 3, name: "Karan Verma", phone: "+91 98765 43213", visits: 6, lastVisit: "02 Dec 2026", loyaltyPoints: 420 },
  { id: 4, name: "Pooja Singh", phone: "+91 98765 43214", visits: 10, lastVisit: "12 Dec 2026", loyaltyPoints: 1100 },
  { id: 5, name: "Vikram Joshi", phone: "+91 98765 43215", visits: 4, lastVisit: "01 Dec 2026", loyaltyPoints: 280 },
  { id: 6, name: "Riya Patel", phone: "+91 98765 43216", visits: 7, lastVisit: "09 Dec 2026", loyaltyPoints: 650 },
  { id: 7, name: "Arjun Kapoor", phone: "+91 98765 43217", visits: 5, lastVisit: "07 Dec 2026", loyaltyPoints: 390 },
];

const STAFF: Staff[] = [
  { id: 0, name: "Aman Verma" },
  { id: 1, name: "Raj" },
  { id: 2, name: "Neha" },
  { id: 3, name: "Pooja" },
];

const CATALOG: CatalogItem[] = [
  { id: 0, label: "Haircut (30 min)", price: 499, type: "Service" },
  { id: 1, label: "Hair Colour (90 min)", price: 2499, type: "Service" },
  { id: 2, label: "Hair Serum (100 ml)", price: 899, type: "Product" },
  { id: 3, label: "Hair Spa (60 min)", price: 1499, type: "Service" },
  { id: 4, label: "Facial (60 min)", price: 1899, type: "Service" },
  { id: 5, label: "Manicure (45 min)", price: 699, type: "Service" },
  { id: 6, label: "Hair Shampoo", price: 599, type: "Product" },
  { id: 7, label: "Haircut + Spa", price: 1799, type: "Package" },
  { id: 8, label: "Manicure + Pedicure", price: 1399, type: "Package" },
];

const INVOICE_TYPES = ["Service Invoice", "Product Invoice", "Package Invoice", "Mixed Invoice"];
const PAYMENT_METHODS = ["Card", "UPI", "Cash", "Wallet"];
const DISCOUNT_OPTIONS = [0, 5, 10, 15, 20, 25, 30, 50, 100];
const TAX_OPTIONS = [0, 5, 12, 18, 28];

function money(value: number): string {
  return `₹${(value / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(dateStr: string): string {
  if (!dateStr) return "—";
  return new Date(dateStr + "T12:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function getTypeIcon(type: string): LucideIcon {
  switch (type) {
    case "Service": return Scissors;
    case "Product": return ShoppingBag;
    case "Package": return Package;
    default: return Scissors;
  }
}

function getTypeColor(type: string): string {
  switch (type) {
    case "Service": return "#f0e2ff";
    case "Product": return "#d5f2ff";
    case "Package": return "#dcffe7";
    default: return "#f0e2ff";
  }
}

export interface NewInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: InvoiceFormData) => void;
}

export default function NewInvoiceModal({ isOpen, onClose, onSubmit }: NewInvoiceModalProps) {
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [invoiceDate, setInvoiceDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split("T")[0];
  });
  const [dueDate, setDueDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split("T")[0];
  });
  const [staffId, setStaffId] = useState<number | null>(null);
  const [invoiceType, setInvoiceType] = useState(INVOICE_TYPES[0]);
  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState(0);
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [emailChannel, setEmailChannel] = useState(false);
  const [whatsappChannel, setWhatsAppChannel] = useState(false);
  const [showItemPicker, setShowItemPicker] = useState(false);
  const modalRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (isOpen) {
      modalRef.current?.showModal();
      // Reset form on open
      setCustomerId(null);
      setInvoiceDate(new Date().toISOString().split("T")[0]);
      setDueDate(new Date().toISOString().split("T")[0]);
      setStaffId(null);
      setInvoiceType(INVOICE_TYPES[0]);
      setLines([]);
      setNotes("");
      setPaymentMethod(0);
      setNotifyCustomer(true);
      setEmailChannel(false);
      setWhatsAppChannel(false);
    } else {
      modalRef.current?.close();
    }
  }, [isOpen]);

  const handleClose = () => {
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (customerId === null) return;
    if (staffId === null) return;
    if (lines.length === 0) return;

    onSubmit({
      customerId,
      invoiceDate,
      dueDate,
      staffId,
      invoiceType,
      lines,
      notes,
      paymentMethod,
      notifyCustomer,
      deliveryChannels: { email: emailChannel, whatsapp: whatsappChannel },
    });
  };

  const addLine = (itemId: number) => {
    const exists = lines.find(l => l.itemId === itemId);
    if (exists) {
      setLines(lines.map(l => l.itemId === itemId ? { ...l, quantity: l.quantity + 1 } : l));
    } else {
      setLines([...lines, { itemId, quantity: 1, discount: 0, tax: 18 }]);
    }
    setShowItemPicker(false);
  };

  const changeQty = (index: number, delta: number) => {
    setLines(lines.map((l, i) => i === index ? { ...l, quantity: Math.max(1, l.quantity + delta) } : l));
  };

  const removeLine = (index: number) => {
    setLines(lines.filter((_, i) => i !== index));
  };

  const calculateTotals = () => {
    let grossTotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;

    lines.forEach(line => {
      const item = CATALOG.find(c => c.id === line.itemId);
      if (!item) return;

      const gross = item.price * 100 * line.quantity;
      const disc = Math.round(gross * line.discount / 100);
      const taxable = gross - disc;
      const tax = Math.round(taxable * line.tax / 100);

      grossTotal += gross;
      discountTotal += disc;
      taxTotal += tax;
    });

    const netTotal = grossTotal - discountTotal + taxTotal;

    return {
      gross: grossTotal / 100,
      discount: discountTotal / 100,
      tax: taxTotal / 100,
      net: netTotal / 100,
    };
  };

  const totals = calculateTotals();

  if (!isOpen) return null;

  return createPortal(
    <dialog
      ref={modalRef}
      id="newInvoiceModal"
      className="new-invoice-modal"
      onClose={handleClose}
    >
      <form onSubmit={handleSubmit} className="new-invoice-form">
        <div className="modal-header">
          <div className="modal-hero">
            <ReceiptText aria-hidden="true" />
          </div>
          <div>
            <h1>New Invoice</h1>
            <p>Create a new invoice for services, products or packages.</p>
          </div>
          <button type="button" className="modal-close" onClick={handleClose} aria-label="Close">
            <X aria-hidden="true" />
          </button>
        </div>

        <div className="modal-body">
          <div className="modal-main">
            {/* Customer Details */}
            <section className="modal-section">
              <h2>
                <UserRound aria-hidden="true" /> Customer Details
              </h2>
              <div className="customer-selector">
                <div className="customer-display">
                  {customerId !== null ? (
                    <>
                      <span className="customer-avatar">{CUSTOMERS[customerId].name.charAt(0)}</span>
                      <div>
                        <strong>{CUSTOMERS[customerId].name}</strong>
                        <br />
                        <small>{CUSTOMERS[customerId].phone}</small>
                      </div>
                    </>
                  ) : (
                    <span className="customer-placeholder">Select a customer</span>
                  )}
                </div>
                <ChevronDown aria-hidden="true" />
                <select
                  id="client"
                  value={customerId ?? ""}
                  onChange={(e) => setCustomerId(e.target.value ? Number(e.target.value) : null)}
                  aria-label="Customer"
                  className="customer-select-overlay"
                >
                  <option value="">Select Customer</option>
                  {CUSTOMERS.map((c, i) => (
                    <option key={c.id} value={i}>{c.name}</option>
                  ))}
                </select>
              </div>

              {customerId !== null && (
                <div className="customer-info">
                  <div>Total Visits <b>{CUSTOMERS[customerId].visits}</b></div>
                  <div>Last Visit <b>{CUSTOMERS[customerId].lastVisit}</b></div>
                  <div>
                    Loyalty Points
                    <b>
                      <span className="loyalty-badge">
                        <Star aria-hidden="true" /> {CUSTOMERS[customerId].loyaltyPoints.toLocaleString()} pts
                      </span>
                    </b>
                  </div>
                </div>
              )}
            </section>

            {/* Invoice Details */}
            <section className="modal-section">
              <h2>
                <CalendarDays aria-hidden="true" /> Invoice Details
              </h2>

              <div className="dates-grid">
                <label>
                  <span>Invoice No. <span className="required">*</span></span>
                  <input id="invoiceNumber" readOnly value="INV-AUTO" />
                </label>
                <label>
                  <span>Invoice Date <span className="required">*</span></span>
                  <div className="date-input-wrapper">
                    <span>{formatDate(invoiceDate)}</span>
                    <CalendarDays aria-hidden="true" />
                    <input
                      type="date"
                      id="issued"
                      value={invoiceDate}
                      onChange={(e) => {
                        setInvoiceDate(e.target.value);
                        if (dueDate < e.target.value) setDueDate(e.target.value);
                      }}
                      min="2024-01-01"
                      max="2030-12-31"
                      className="date-overlay"
                      required
                    />
                  </div>
                </label>
                <label>
                  <span>Due Date</span>
                  <div className="date-input-wrapper">
                    <span>{formatDate(dueDate)}</span>
                    <CalendarDays aria-hidden="true" />
                    <input
                      type="date"
                      id="due"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      min={invoiceDate}
                      max="2030-12-31"
                      className="date-overlay"
                    />
                  </div>
                </label>
              </div>

              <div className="staff-row">
                <label>
                  <span>Staff <span className="required">*</span></span>
                  <div className="staff-selector">
                    <div className="staff-display">
                      {staffId !== null ? (
                        <>
                          <span className="staff-avatar">{STAFF[staffId].name.charAt(0)}</span>
                          <span>{STAFF[staffId].name}</span>
                        </>
                      ) : (
                        <span className="staff-placeholder">Select staff</span>
                      )}
                    </div>
                    <ChevronDown aria-hidden="true" />
                    <select
                      id="stylist"
                      value={staffId ?? ""}
                      onChange={(e) => setStaffId(e.target.value ? Number(e.target.value) : null)}
                      className="staff-select-overlay"
                    >
                      <option value="">Select Staff</option>
                      {STAFF.map((s, i) => (
                        <option key={s.id} value={i}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                </label>
                <label>
                  <span>Invoice Type</span>
                  <select
                    id="kind"
                    value={invoiceType}
                    onChange={(e) => setInvoiceType(e.target.value)}
                  >
                    {INVOICE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </label>
              </div>
            </section>

            {/* Add Services / Products */}
            <section className="modal-section">
              <div className="section-header">
                <h2>
                  <Scissors aria-hidden="true" /> Add Services / Products
                </h2>
                <button type="button" className="btn-primary" onClick={() => setShowItemPicker(true)}>
                  <Plus aria-hidden="true" /> Add Item
                </button>
              </div>

              <div className="entries">
                <div className="entry-header">
                  <span>Item</span>
                  <span>Type</span>
                  <span>Qty</span>
                  <span>Price</span>
                  <span>Discount</span>
                  <span>Tax (GST)</span>
                  <span>Amount</span>
                </div>

                {lines.length > 0 ? (
                  lines.map((line, index) => {
                    const item = CATALOG.find(c => c.id === line.itemId);
                    if (!item) return null;

                    const gross = item.price * line.quantity;
                    const disc = Math.round(gross * line.discount / 100);
                    const taxable = gross - disc;
                    const tax = Math.round(taxable * line.tax / 100);
                    const amount = gross - disc + tax;

                    const TypeIcon = getTypeIcon(item.type);
                    return (
                      <div key={index} className="entry">
                        <div className="entry-item">
                          <span className="item-icon" style={{ background: getTypeColor(item.type) }}>
                            <TypeIcon aria-hidden="true" />
                          </span>
                          <span>{item.label}</span>
                        </div>
                        <span className="entry-type" style={{ background: getTypeColor(item.type) }}>
                          {item.type}
                        </span>
                        <div className="qty-controls">
                          <button type="button" className="qty-btn" onClick={() => changeQty(index, -1)} aria-label="Decrease">
                            <Minus aria-hidden="true" />
                          </button>
                          <span>{line.quantity}</span>
                          <button type="button" className="qty-btn" onClick={() => changeQty(index, 1)} aria-label="Increase">
                            <Plus aria-hidden="true" />
                          </button>
                        </div>
                        <span>₹{item.price.toLocaleString("en-IN")}</span>
                        <select
                          value={line.discount}
                          onChange={(e) => setLines(lines.map((l, i) => i === index ? { ...l, discount: Number(e.target.value) } : l))}
                          aria-label={`Discount for ${item.label}`}
                        >
                          {DISCOUNT_OPTIONS.map(d => <option key={d} value={d}>{d}%</option>)}
                        </select>
                        <select
                          value={line.tax}
                          onChange={(e) => setLines(lines.map((l, i) => i === index ? { ...l, tax: Number(e.target.value) } : l))}
                          aria-label={`GST for ${item.label}`}
                        >
                          {TAX_OPTIONS.map(t => <option key={t} value={t}>{t}%</option>)}
                        </select>
                        <strong>₹{amount.toLocaleString("en-IN")}</strong>
                        <button type="button" className="entry-delete" onClick={() => removeLine(index)} aria-label={`Remove ${item.label}`}>
                          <Trash2 aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })
                ) : (
                  <div className="empty-entries">Add an item to create an invoice.</div>
                )}
              </div>
            </section>
          </div>

          {/* Sidebar - Invoice Summary */}
          <aside className="modal-sidebar">
            <section className="modal-section summary-section">
              <h2>
                <Layers aria-hidden="true" /> Invoice Summary
              </h2>
              <div className="summary-totals">
                <div className="summary-row">
                  <span>Subtotal</span>
                  <span>₹{totals.gross.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="summary-row">
                  <span>Discount</span>
                  <span className="discount">- ₹{totals.discount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="summary-row">
                  <span>Tax (GST)</span>
                  <span>+ ₹{totals.tax.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="summary-row total">
                  <span>Total</span>
                  <strong>₹{totals.net.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</strong>
                </div>
              </div>
            </section>

            {/* Notes */}
            <label className="notes-section">
              <span className="notes-label">
                <FileText aria-hidden="true" /> Notes (Optional)
              </span>
              <textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add notes for this invoice..."
                maxLength={1000}
                rows={3}
              />
            </label>

            {/* Payment Method */}
            <div className="payment-section">
              <div className="payment-label">
                <CreditCard aria-hidden="true" />
                <span>Payment Method <span className="required">*</span></span>
              </div>
              <div className="payment-options" role="radiogroup" aria-label="Payment method">
                {PAYMENT_METHODS.map((method, index) => (
                  <button
                    key={method}
                    type="button"
                    className={`payment-option ${paymentMethod === index ? "active" : ""}`}
                    onClick={() => setPaymentMethod(index)}
                    aria-pressed={paymentMethod === index}
                  >
                    {index === 0 && <CreditCard aria-hidden="true" />}
                    {index === 1 && <CreditCard aria-hidden="true" />}
                    {index === 2 && <ReceiptText aria-hidden="true" />}
                    {index === 3 && <FileText aria-hidden="true" />}
                    {method}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        </div>

        {/* Bottom Bar */}
        <div className="modal-footer">
          <label className="notify-option">
            <input
              type="checkbox"
              id="notify"
              checked={notifyCustomer}
              onChange={(e) => setNotifyCustomer(e.target.checked)}
            />
            Send invoice to customer
          </label>

          <div className="delivery-channels">
            <button
              type="button"
              className={`delivery-channel ${emailChannel ? "active" : ""}`}
              onClick={() => setEmailChannel(!emailChannel)}
              aria-pressed={emailChannel}
              disabled={!notifyCustomer}
            >
              <Mail aria-hidden="true" /> Email
            </button>
            <button
              type="button"
              className={`delivery-channel ${whatsappChannel ? "active" : ""}`}
              onClick={() => setWhatsAppChannel(!whatsappChannel)}
              aria-pressed={whatsappChannel}
              disabled={!notifyCustomer}
            >
              <MessageCircle aria-hidden="true" style={{ color: "#00522c" }} /> WhatsApp
            </button>
          </div>

          <div className="footer-actions">
            <button type="button" className="btn-secondary" onClick={handleClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={lines.length === 0 || customerId === null || staffId === null}>
              <Printer aria-hidden="true" /> Create Invoice
            </button>
          </div>
        </div>
      </form>

      {/* Item Picker Modal */}
      {showItemPicker && (
        <dialog id="itemPicker" className="item-picker-modal" onClose={() => setShowItemPicker(false)}>
          <div className="picker-header">
            <h2>Add Service / Product</h2>
            <button type="button" className="modal-close" onClick={() => setShowItemPicker(false)} aria-label="Close">
              <X aria-hidden="true" />
            </button>
          </div>
          <div className="picker-body">
            <div className="picker-search">
              <Search aria-hidden="true" />
              <input type="search" placeholder="Search items..." />
            </div>
            <div className="picker-tabs">
              <button type="button" className="active">All</button>
              <button type="button">Services</button>
              <button type="button">Products</button>
              <button type="button">Packages</button>
            </div>
            <div className="picker-items">
              {CATALOG.map((item) => {
                const TypeIcon = getTypeIcon(item.type);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="picker-item"
                    onClick={() => addLine(item.id)}
                  >
                    <span className="picker-item-icon" style={{ background: getTypeColor(item.type) }}>
                      <TypeIcon aria-hidden="true" />
                    </span>
                    <div className="picker-item-info">
                      <span className="picker-item-name">{item.label}</span>
                      <span className="picker-item-type">{item.type}</span>
                    </div>
                    <span className="picker-item-price">₹{item.price.toLocaleString("en-IN")}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </dialog>
      )}
    </dialog>,
    document.body
  );
}