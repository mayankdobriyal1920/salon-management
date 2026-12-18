"use client";
/* eslint-disable @next/next/no-img-element -- service images are static assets */

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  CreditCard,
  Download,
  LayoutGrid,
  List,
  MoreHorizontal,
  MousePointer,
  Package,
  Plus,
  Receipt,
  Search,
  Smartphone,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { BillingPageHeader } from "./billing-subnav";
import "../../styles/billing-pos.css";

interface ServiceItem {
  id: number;
  name: string;
  category: string;
  duration: number;
  price: number;
  image: string;
  staff: string;
  popular: boolean;
}

interface CartItem {
  service: ServiceItem;
  qty: number;
  staff: string;
  discount: number;
}

const CATEGORIES = ["All", "Hair", "Skin & Beauty", "Spa & Wellness", "Nail", "Men's Grooming", "Packages", "Add-ons"];
const STAFF = ["Any", "Aman", "Neha", "Raj", "Pooja"];
const PAYMENT_METHODS = ["Cash", "Card", "UPI", "Wallet", "Split Payment", "Other"];

const SAMPLE_SERVICES: ServiceItem[] = [
  { id: 1, name: "Haircut", category: "Hair", duration: 30, price: 499, image: "/services/category-0.webp", staff: "Aman", popular: true },
  { id: 2, name: "Hair Colour", category: "Hair", duration: 90, price: 2499, image: "/services/category-1.webp", staff: "Neha", popular: true },
  { id: 3, name: "Beard Trim", category: "Men's Grooming", duration: 20, price: 299, image: "/services/category-2.webp", staff: "Raj", popular: false },
  { id: 4, name: "Facial", category: "Skin & Beauty", duration: 60, price: 1899, image: "/services/category-3.webp", staff: "Pooja", popular: true },
  { id: 5, name: "Hair Spa", category: "Hair", duration: 60, price: 1499, image: "/services/category-4.webp", staff: "Aman", popular: false },
  { id: 6, name: "Manicure", category: "Nail", duration: 45, price: 699, image: "/services/category-5.webp", staff: "Pooja", popular: false },
  { id: 7, name: "Pedicure", category: "Nail", duration: 60, price: 899, image: "/services/category-6.webp", staff: "Pooja", popular: false },
  { id: 8, name: "De-Tan Facial", category: "Skin & Beauty", duration: 45, price: 1299, image: "/services/category-7.webp", staff: "Pooja", popular: true },
  { id: 9, name: "Manicure + Pedicure", category: "Packages", duration: 90, price: 1499, image: "/services/category-6.webp", staff: "Pooja", popular: true },
  { id: 10, name: "Haircut + Beard", category: "Packages", duration: 45, price: 749, image: "/services/category-2.webp", staff: "Raj", popular: false },
  { id: 11, name: "Keratin Treatment", category: "Hair", duration: 120, price: 4999, image: "/services/category-4.webp", staff: "Neha", popular: true },
  { id: 12, name: "Hair Smoothening", category: "Hair", duration: 120, price: 3999, image: "/services/category-4.webp", staff: "Neha", popular: false },
];

const CUSTOMERS = [
  { id: 1, name: "Megha Desai", phone: "+91 98765 43210", avatar: "/customers/member0.png", loyalty: "Gold Member", visits: 42, spend: 212400, points: 8500, preferred: "Neha" },
  { id: 2, name: "Priya Sharma", phone: "+91 97654 32109", avatar: "/customers/member1.png", loyalty: "Gold Member", visits: 38, spend: 124500, points: 5200, preferred: "Neha" },
  { id: 3, name: "Rohit Verma", phone: "+91 91234 56780", avatar: "/customers/member2.png", loyalty: "Silver Member", visits: 24, spend: 45800, points: 2400, preferred: "Aman" },
  { id: 4, name: "Sneha Gupta", phone: "+91 99887 66554", avatar: "/customers/member3.png", loyalty: "Silver Member", visits: 12, spend: 22800, points: 1200, preferred: "Pooja" },
  { id: 5, name: "Karan Mehta", phone: "+91 90123 44556", avatar: "/customers/member4.png", loyalty: "Bronze Member", visits: 8, spend: 8900, points: 400, preferred: "Raj" },
];

const DISCOUNTS = [
  { code: "GOLD10", label: "Gold Member 10%", value: 10, type: "percent" },
  { code: "SILVER5", label: "Silver Member 5%", value: 5, type: "percent" },
  { code: "WELCOME500", label: "Welcome ₹500 Off", value: 500, type: "flat" },
];

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function BillingPosPage() {
  const [category, setCategory] = useState(0);
  const [query, setQuery] = useState("");
  const [gridView, setGridView] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discount, setDiscount] = useState("");
  const [customer, setCustomer] = useState<typeof CUSTOMERS[0] | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [received, setReceived] = useState("");
  const [printReceipt, setPrintReceipt] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SAMPLE_SERVICES.filter((service) =>
      (category === 0 || service.category === CATEGORIES[category]) &&
      (!q || `${service.name} ${service.category}`.toLowerCase().includes(q))
    );
  }, [category, query]);

  const subtotal = cart.reduce((sum, item) => sum + item.service.price * item.qty, 0);
  const discountAmount = cart.reduce((sum, item) => sum + (item.service.price * item.qty * item.discount / 100), 0);
  const gst = Math.round((subtotal - discountAmount) * 0.18);
  const total = subtotal - discountAmount + gst;

  function addToCart(service: ServiceItem) {
    setCart((prev) => {
      const existing = prev.find((item) => item.service.id === service.id);
      if (existing) {
        return prev.map((item) => item.service.id === service.id ? { ...item, qty: item.qty + 1 } : item);
      }
      return [...prev, { service, qty: 1, staff: service.staff, discount: 0 }];
    });
    showToast(`${service.name} added to bill.`);
  }

  function updateQty(id: number, delta: number) {
    setCart((prev) => prev.map((item) =>
      item.service.id === id ? { ...item, qty: Math.max(1, item.qty + delta) } : item
    ));
  }

  function removeFromCart(id: number) {
    setCart((prev) => prev.filter((item) => item.service.id !== id));
    showToast("Item removed from bill.");
  }

  function applyDiscount() {
    const found = DISCOUNTS.find((d) => d.code.toLowerCase() === discount.trim().toLowerCase());
    if (found) {
      showToast(`Discount ${found.label} applied.`);
    } else {
      showToast("Invalid discount code.");
    }
  }

  function checkout() {
    if (cart.length === 0) { showToast("Add items to bill first."); return; }
    const receivedInput = document.querySelector('.payment-row input') as HTMLInputElement;
    const receivedValue = receivedInput?.value || received;
    if (!receivedValue) { showToast("Enter received amount."); return; }
    const receivedAmount = Number(receivedValue);
    if (receivedAmount < total) { showToast("Received amount is less than total."); return; }
    showToast(`Bill saved. Change: ${money(receivedAmount - total)}`);
    setPrintReceipt(true);
    setTimeout(() => setPrintReceipt(false), 3000);
    setCart([]);
    setDiscount("");
    setReceived("");
  }

  return (
    <div className="billing-page">
      <BillingPageHeader
        title="New Bill (POS)"
        subtitle="Select services, add to cart and proceed to payment."
        actions={[
          { label: "Quick Sale", icon: <MousePointer />, onClick: () => showToast("Quick sale mode activated.") },
          { label: "New Bill", icon: <Plus />, primary: true, onClick: () => showToast("New bill started.") },
        ]}
      />

      <div className="pos-workspace">
        {/* Catalog */}
        <section className="pos-catalog">
          <div className="pos-toolbar">
            <select value={category} onChange={(e) => setCategory(Number(e.target.value))} aria-label="Category">
              {CATEGORIES.map((label, index) => <option key={label} value={index}>{label}</option>)}
            </select>
            <label className="pos-search">
              <Search aria-hidden="true" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search services..." aria-label="Search services" />
            </label>
            <div className="pos-view-toggle">
              <button type="button" className={!gridView ? "active" : ""} onClick={() => setGridView(false)} aria-label="List view"><List aria-hidden="true" /></button>
              <button type="button" className={gridView ? "active" : ""} onClick={() => setGridView(true)} aria-label="Grid view"><LayoutGrid aria-hidden="true" /></button>
            </div>
          </div>

          {!gridView ? (
            <div className="pos-table-wrap">
              <table className="pos-table">
                <thead><tr><th>Service</th><th>Duration</th><th>Price</th><th>Staff</th><th></th></tr></thead>
                <tbody>
                  {filtered.map((service) => (
                    <tr key={service.id} onClick={() => addToCart(service)}>
                      <td>
                        <span className="pos-service">
                          <img src={service.image} alt="" />
                          <div><strong>{service.name}</strong><small>{service.category}</small></div>
                        </span>
                      </td>
                      <td>{service.duration} min</td>
                      <td className="pos-price">{money(service.price)}</td>
                      <td><span className="pos-staff">{service.staff}</span></td>
                      <td><Plus aria-hidden="true" className="pos-add" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="pos-grid-view">
              {filtered.map((service) => (
                <button key={service.id} type="button" onClick={() => addToCart(service)}>
                  <img src={service.image} alt="" />
                  <strong>{service.name}</strong>
                  <small>{service.category}</small>
                  <span>{service.duration} min · {money(service.price)}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Current Bill */}
        <section className="pos-bill">
          <header className="bill-header">
            <h2>Current Bill <small>SD-1030</small></h2>
            <div className="bill-header-actions">
              <button type="button" className="bill-action" onClick={() => showToast("Discount applied.")}><Download aria-hidden="true" /> Apply Discount</button>
              <button type="button" className="bill-action" onClick={() => showToast("Hold bill saved.")}><MoreHorizontal aria-hidden="true" /> Hold Bill</button>
              <button type="button" className="bill-action clear" onClick={() => { setCart([]); showToast("Bill cleared."); }}><Trash2 aria-hidden="true" /> Clear</button>
            </div>
          </header>

          {cart.length > 0 ? (
            <>
              <div className="bill-table-wrap">
                <table className="bill-table">
                  <thead><tr><th>Service</th><th>Staff</th><th>Qty</th><th>Price</th><th>Disc %</th><th>Amount</th><th></th></tr></thead>
                  <tbody>
                    {cart.map((item) => (
                      <tr key={item.service.id}>
                        <td><strong>{item.service.name}</strong></td>
                        <td>
                          <select value={item.staff} onChange={(e) => setCart((prev) => prev.map((i) => i.service.id === item.service.id ? { ...i, staff: e.target.value } : i))}>
                            {STAFF.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td>
                          <div className="qty-stepper">
                            <button onClick={() => updateQty(item.service.id, -1)}>-</button>
                            <span>{item.qty}</span>
                            <button onClick={() => updateQty(item.service.id, 1)}>+</button>
                          </div>
                        </td>
                        <td>{money(item.service.price)}</td>
                        <td>
                          <input type="number" min="0" max="100" value={item.discount} onChange={(e) => setCart((prev) => prev.map((i) => i.service.id === item.service.id ? { ...i, discount: Math.min(100, Math.max(0, Number(e.target.value) || 0)) } : i))} />
                        </td>
                        <td className="bill-amount">{money(item.service.price * item.qty * (1 - item.discount / 100))}</td>
                        <td><button className="bill-remove" onClick={() => removeFromCart(item.service.id)}><Trash2 aria-hidden="true" /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bill-summary">
                <div className="bill-row"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
                <div className="bill-row"><span>Discount</span><strong className="bill-discount">−{money(discountAmount)}</strong></div>
                <div className="bill-row"><span>Taxable Amount</span><strong>{money(subtotal - discountAmount)}</strong></div>
                <div className="bill-row"><span>GST (18%)</span><strong>{money(gst)}</strong></div>
                <div className="bill-row bill-total"><span>Total Payable</span><strong>{money(total)}</strong></div>
              </div>

              <div className="bill-discount-code">
                <label><span>Discount Code</span><input type="text" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="e.g. GOLD10" /> <button type="button" onClick={applyDiscount}>Apply</button></label>
              </div>
            </>
          ) : (
            <div className="bill-empty">Add services from the catalog to start a bill.</div>
          )}

          {printReceipt && <div className="bill-receipt">Printing receipt...</div>}
        </section>

        {/* Customer + Payment */}
        <section className="pos-payment">
          <header><h2>Customer Details</h2></header>

          {customer ? (
            <div className="payment-customer">
              <img src={customer.avatar} alt="" />
              <div>
                <strong>{customer.name}</strong>
                <small>{customer.loyalty} · {customer.points} pts</small>
              </div>
              <button type="button" className="payment-change" onClick={() => setCustomer(null)}><X aria-hidden="true" /></button>
            </div>
          ) : (
            <div className="payment-customer-empty">
              <p>No customer selected</p>
              <div className="payment-customers">
                {CUSTOMERS.map((c) => (
                  <button key={c.id} type="button" className="payment-customer-option" onClick={() => setCustomer(c)}>
                    <img src={c.avatar} alt="" />
                    <span><strong>{c.name}</strong><small>{c.loyalty}</small></span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="payment-methods">
            <h3>Payment Method</h3>
            <div className="payment-options">
              {PAYMENT_METHODS.map((method) => (
                <button key={method} type="button" className={paymentMethod === method ? "active" : ""} onClick={() => setPaymentMethod(method)}>
                  {method === "Cash" && <Wallet aria-hidden="true" />}
                  {method === "Card" && <CreditCard aria-hidden="true" />}
                  {method === "UPI" && <Smartphone aria-hidden="true" />}
                  {method === "Wallet" && <Wallet aria-hidden="true" />}
                  {method === "Split Payment" && <Package aria-hidden="true" />}
                  {method === "Other" && <MoreHorizontal aria-hidden="true" />}
                  <span>{method}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="payment-receive">
            <h3>Receive Payment</h3>
            <div className="payment-row">
              <label><span>Total Payable</span><strong>{money(total)}</strong></label>
              <label><span>Received</span><input type="number" min={0} step="1" value={received} onChange={(e) => setReceived(e.target.value)} placeholder="0" /></label>
            </div>
            <div className="payment-row">
              <label><span>Change</span><strong>{money(Math.max(0, Number(received || 0) - total))}</strong></label>
            </div>
            <button type="button" className="payment-proceed" onClick={checkout} disabled={cart.length === 0}>
              <ArrowRight aria-hidden="true" /> Proceed to Payment
            </button>
            <p className="payment-note">Generate Invoice &amp; Send Customer <input type="checkbox" defaultChecked /></p>
          </div>
        </section>
      </div>

      {toast && <div className="pos-toast" role="status">{toast}</div>}
    </div>
  );
}

export default BillingPosPage;
