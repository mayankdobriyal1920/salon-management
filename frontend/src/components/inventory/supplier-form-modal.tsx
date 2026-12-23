"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Building2,
  Check,
  FileText,
  Mail,
  MapPin,
  Paperclip,
  Phone,
  UsersRound,
  X,
} from "lucide-react";
import type { Supplier } from "./inventory-dashboard";
import "../../styles/purchase-order-modal.css";
import "../../styles/supplier-form-modal.css";

const STEPS = [
  { title: "Basic Details", subtitle: "Supplier information" },
  { title: "Contact & Address", subtitle: "Communication details" },
  { title: "Business & Terms", subtitle: "GSTIN, payment and other terms" },
  { title: "Additional Info", subtitle: "Notes and documents" },
];
const TYPES = [
  "Product Supplier", "Brand Distributor", "Distributor", "General Supplier",
];
const CATEGORIES = ["Hair Care", "Skin Care", "Salon Essentials", "Waxing", "Other"];
const PAYMENT_TERMS = [
  "Net 30 Days", "Net 15 Days", "Net 45 Days", "Net 60 Days",
  "Due on Receipt", "Advance Payment",
];
const CURRENCIES = ["INR (₹)", "USD ($)", "SGD ($)", "EUR (€)", "GBP (£)"];

export interface SupplierFormValues {
  supplierCode: string;
  name: string;
  type: string;
  status: "Active" | "On Hold" | "Inactive" | "Draft";
  category: string;
  contact: string;
  phone: string;
  email: string;
  billingAddress: string;
  sameAsBilling: boolean;
  shippingAddress: string;
  gstin: string;
  pan: string;
  paymentTerms: string;
  creditLimit: number;
  deliveryLeadDays: number;
  currency: string;
  notes: string;
  /** New attachment file — uploaded to the API (R2). */
  attachmentFile?: File;
  /** True when an existing attachment was removed without picking a new one. */
  removeAttachment?: boolean;
}

function storedToStatus(raw?: string | null): SupplierFormValues["status"] {
  if (raw === "on_hold") return "On Hold";
  if (raw === "inactive") return "Inactive";
  if (raw === "draft") return "Draft";
  return "Active";
}

/** Add/Edit Supplier modal — 4-step wizard matching the desktop design. */
export default function SupplierFormModal({
  initialCode,
  supplier,
  onClose,
  onSave,
}: {
  initialCode: string;
  supplier?: Supplier | null;
  onClose: () => void;
  onSave: (values: SupplierFormValues) => Promise<void>;
}) {
  const [step, setStep] = useState(0);
  const [supplierCode, setSupplierCode] = useState(supplier?.code ?? initialCode);
  const [name, setName] = useState(supplier?.name ?? "");
  const [type, setType] = useState(supplier?.type ?? TYPES[0]);
  const [status, setStatus] = useState<SupplierFormValues["status"]>(
    supplier ? storedToStatus(supplier.storedStatus) : "Active",
  );
  const [category, setCategory] = useState(supplier?.category ?? CATEGORIES[0]);
  const [contact, setContact] = useState(supplier?.contact ?? "");
  const [phone, setPhone] = useState(supplier?.phone ?? "");
  const [email, setEmail] = useState(supplier?.email ?? "");
  const [billingAddress, setBillingAddress] = useState(supplier?.billingAddress ?? "");
  const [sameAsBilling, setSameAsBilling] = useState(supplier?.sameAsBilling ?? true);
  const [shippingAddress, setShippingAddress] = useState(supplier?.shippingAddress ?? "");
  const [gstin, setGstin] = useState(supplier?.gstin ?? "");
  const [pan, setPan] = useState(supplier?.pan ?? "");
  const [paymentTerms, setPaymentTerms] = useState(supplier?.paymentTerms ?? PAYMENT_TERMS[0]);
  const [creditLimit, setCreditLimit] = useState(String(supplier?.creditLimit ?? ""));
  const [deliveryLeadDays, setDeliveryLeadDays] = useState(String(supplier?.deliveryLeadDays ?? ""));
  const [currency, setCurrency] = useState(supplier?.currency ?? CURRENCIES[0]);
  const [notes, setNotes] = useState(supplier?.notes ?? "");
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [attachmentPreview, setAttachmentPreview] = useState<string>(
    supplier?.attachmentUrl ?? "",
  );
  const [removeAttachment, setRemoveAttachment] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (attachmentPreview.startsWith("blob:")) URL.revokeObjectURL(attachmentPreview);
    };
  }, [attachmentPreview]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  function chooseFile(file: File | undefined) {
    if (!file) return;
    if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) {
      setError("Upload a PDF, JPG or PNG file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Attachment must be 10 MB or smaller.");
      return;
    }
    setAttachmentFile(file);
    setAttachmentPreview(URL.createObjectURL(file));
    setRemoveAttachment(false);
    setError("");
  }

  function removeFile() {
    setAttachmentFile(null);
    setAttachmentPreview("");
    if (supplier?.attachmentUrl) setRemoveAttachment(true);
  }

  function validateStep(target: number): boolean {
    if (target === 1 || target > 1) {
      if (!supplierCode.trim() || !name.trim() || !type) {
        setError("Complete all required Basic Details.");
        setStep(0);
        return false;
      }
    }
    if (target === 2 || target > 2) {
      if (!contact.trim() || !phone.trim() || !email.trim() || !billingAddress.trim()) {
        setError("Complete all required Contact & Address fields.");
        setStep(1);
        return false;
      }
    }
    setError("");
    return true;
  }

  async function save(draft: boolean) {
    if (saving || !validateStep(3)) return;
    setSaving(true);
    setError("");
    try {
      await onSave({
        supplierCode: supplierCode.trim().toUpperCase(),
        name: name.trim(),
        type,
        status: draft ? "Draft" : status,
        category,
        contact: contact.trim(),
        phone: phone.trim(),
        email: email.trim(),
        billingAddress: billingAddress.trim(),
        sameAsBilling,
        shippingAddress: sameAsBilling ? "" : shippingAddress.trim(),
        gstin: gstin.trim().toUpperCase(),
        pan: pan.trim().toUpperCase(),
        paymentTerms,
        creditLimit: creditLimit === "" ? 0 : Number(creditLimit),
        deliveryLeadDays: deliveryLeadDays === "" ? 0 : Number(deliveryLeadDays),
        currency,
        notes: notes.trim(),
        attachmentFile: attachmentFile ?? undefined,
        removeAttachment: !attachmentFile && removeAttachment,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the supplier.");
    } finally {
      setSaving(false);
    }
  }

  const statusTone = status === "On Hold" ? "held" : status === "Draft" ? "draft" : "";

  return (
    <div className="po-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
      <section className="po-modal" role="dialog" aria-modal="true" aria-labelledby="sf-modal-title">
        <header className="po-modal-top">
          <span className="po-modal-top-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 21a8 8 0 0 1 13.292-6" /><circle cx="10" cy="8" r="5" />
              <path d="M19 16v6" /><path d="M22 19h-6" />
            </svg>
          </span>
          <div className="po-modal-top-copy">
            <h1 id="sf-modal-title">{supplier ? "Edit Supplier" : "Add Supplier"}</h1>
            <p>Create a new supplier profile to manage purchases and inventory.</p>
          </div>
          <button type="button" className="po-modal-close" aria-label="Close supplier form" onClick={onClose} disabled={saving}>
            <X aria-hidden="true" />
          </button>
        </header>

        <div className="po-modal-layout">
          <nav className="po-steps" aria-label="Supplier form sections">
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
            id="sf-form"
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              void save(false);
            }}
          >
            {step === 0 && (
              <section className="po-panel">
                <h2 className="po-panel-head"><Building2 aria-hidden="true" /> Basic Details</h2>
                <div className="sf-row sf-row-two">
                  <label className="sf-field">
                    <span>Supplier Name <em>*</em></span>
                    <span className="sf-input"><input required maxLength={90} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Beauty Supplies Pvt. Ltd." /></span>
                  </label>
                  <label className="sf-field">
                    <span>Supplier Type <em>*</em></span>
                    <span className="sf-input">
                      <select required value={type} onChange={(event) => setType(event.target.value)}>
                        {TYPES.map((item) => <option key={item}>{item}</option>)}
                      </select>
                    </span>
                  </label>
                </div>
                <div className="sf-row">
                  <label className="sf-field">
                    <span>Supplier Code <em>*</em></span>
                    <span className="sf-input"><input required maxLength={24} value={supplierCode} onChange={(event) => setSupplierCode(event.target.value.toUpperCase())} /></span>
                  </label>
                  <label className="sf-field">
                    <span>Status <em>*</em></span>
                    <span className={`sf-input sf-status-dot ${statusTone}`}>
                      <select value={status} onChange={(event) => setStatus(event.target.value as SupplierFormValues["status"])}>
                        <option>Active</option><option>On Hold</option><option>Inactive</option>
                      </select>
                    </span>
                  </label>
                  <label className="sf-field">
                    <span>Supplier Category</span>
                    <span className="sf-input">
                      <select value={category} onChange={(event) => setCategory(event.target.value)}>
                        {CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                      </select>
                    </span>
                  </label>
                </div>
                <div className="po-step-actions">
                  <span />
                  <button type="button" onClick={() => { if (validateStep(1)) setStep(1); }}>Next: Contact &amp; Address</button>
                </div>
              </section>
            )}

            {step === 1 && (
              <section className="po-panel">
                <h2 className="po-panel-head"><UsersRound aria-hidden="true" /> Contact &amp; Address</h2>
                <div className="sf-row">
                  <label className="sf-field">
                    <span>Contact Person <em>*</em></span>
                    <span className="sf-input"><input required maxLength={70} value={contact} onChange={(event) => setContact(event.target.value)} /></span>
                  </label>
                  <label className="sf-field">
                    <span>Phone <em>*</em></span>
                    <span className="sf-input">
                      <Phone aria-hidden="true" />
                      <input type="tel" required maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} />
                    </span>
                  </label>
                  <label className="sf-field">
                    <span>Email <em>*</em></span>
                    <span className="sf-input">
                      <Mail aria-hidden="true" />
                      <input type="email" required maxLength={110} value={email} onChange={(event) => setEmail(event.target.value)} />
                    </span>
                  </label>
                </div>
                <div className="sf-row sf-row-address">
                  <label className="sf-field">
                    <span>Billing Address <em>*</em></span>
                    <textarea required rows={3} maxLength={500} value={billingAddress} onChange={(event) => setBillingAddress(event.target.value)} placeholder="Street, area, city, state, PIN" />
                  </label>
                  <div>
                    <label className="sf-check">
                      <input type="checkbox" checked={sameAsBilling} onChange={(event) => setSameAsBilling(event.target.checked)} />
                      Same as Billing Address
                    </label>
                    <label className="sf-field">
                      <span>Shipping Address</span>
                      <textarea rows={2} maxLength={500} value={sameAsBilling ? billingAddress : shippingAddress} readOnly={sameAsBilling} onChange={(event) => setShippingAddress(event.target.value)} placeholder="Delivery address" />
                    </label>
                  </div>
                </div>
                <div className="po-step-actions">
                  <button type="button" onClick={() => setStep(0)}>Back</button>
                  <button type="button" onClick={() => { if (validateStep(2)) setStep(2); }}>Next: Business &amp; Terms</button>
                </div>
              </section>
            )}

            {step === 2 && (
              <section className="po-panel">
                <h2 className="po-panel-head"><MapPin aria-hidden="true" /> Business &amp; Terms</h2>
                <div className="sf-row">
                  <label className="sf-field">
                    <span>GSTIN</span>
                    <span className="sf-input"><input maxLength={20} value={gstin} onChange={(event) => setGstin(event.target.value.toUpperCase())} placeholder="27AABCB1234F1Z5" /></span>
                  </label>
                  <label className="sf-field">
                    <span>PAN</span>
                    <span className="sf-input"><input maxLength={12} value={pan} onChange={(event) => setPan(event.target.value.toUpperCase())} placeholder="AABCB1234F" /></span>
                  </label>
                  <label className="sf-field">
                    <span>Payment Terms</span>
                    <span className="sf-input">
                      <select value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)}>
                        {PAYMENT_TERMS.map((term) => <option key={term}>{term}</option>)}
                      </select>
                    </span>
                  </label>
                </div>
                <div className="sf-row">
                  <label className="sf-field">
                    <span>Credit Limit (₹)</span>
                    <span className="sf-input"><input inputMode="decimal" maxLength={20} value={creditLimit} onChange={(event) => setCreditLimit(event.target.value)} placeholder="0" /></span>
                  </label>
                  <label className="sf-field">
                    <span>Delivery Lead Time (Days)</span>
                    <span className="sf-input"><input type="number" min="0" max="999" value={deliveryLeadDays} onChange={(event) => setDeliveryLeadDays(event.target.value)} placeholder="0" /></span>
                  </label>
                  <label className="sf-field">
                    <span>Currency</span>
                    <span className="sf-input">
                      <select value={currency} onChange={(event) => setCurrency(event.target.value)}>
                        {CURRENCIES.map((item) => <option key={item}>{item}</option>)}
                      </select>
                    </span>
                  </label>
                </div>
                <div className="po-step-actions">
                  <button type="button" onClick={() => setStep(1)}>Back</button>
                  <button type="button" onClick={() => { if (validateStep(3)) setStep(3); }}>Next: Additional Info</button>
                </div>
              </section>
            )}

            {step === 3 && (
              <section className="po-panel">
                <h2 className="po-panel-head"><FileText aria-hidden="true" /> Additional Info</h2>
                <div className="sf-row sf-row-two">
                  <label className="sf-field">
                    <span>Remarks / Notes</span>
                    <textarea rows={3} maxLength={300} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Internal notes about this supplier" />
                    <small className="sf-counter">{notes.length}/300</small>
                  </label>
                  <div className="sf-field">
                    <div className="sf-attach-head">
                      <Paperclip aria-hidden="true" /> Attachments <small>(Optional)</small>
                    </div>
                    <div className="sf-upload">
                      <button type="button" onClick={() => fileRef.current?.click()}>
                        <Paperclip aria-hidden="true" /> Upload File
                      </button>
                      {attachmentPreview ? (
                        supplier?.attachmentUrl && !attachmentFile ? (
                          <a href={attachmentPreview} target="_blank" rel="noreferrer">View attachment</a>
                        ) : (
                          <small title={attachmentFile?.name}>{attachmentFile?.name}</small>
                        )
                      ) : (
                        <small>PDF, JPG, PNG (Max 10 MB)</small>
                      )}
                      {(attachmentFile || attachmentPreview) && (
                        <button type="button" className="remove" onClick={removeFile} disabled={saving}>Remove</button>
                      )}
                      <input
                        ref={fileRef}
                        type="file"
                        accept="application/pdf,image/jpeg,image/png"
                        hidden
                        onChange={(event) => {
                          chooseFile(event.target.files?.[0]);
                          event.currentTarget.value = "";
                        }}
                      />
                    </div>
                  </div>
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
          <button type="submit" form="sf-form" className="po-submit" disabled={saving}>
            <Check aria-hidden="true" />
            {saving ? "Saving…" : supplier ? "Save Changes" : "Add Supplier"}
          </button>
        </footer>
      </section>
    </div>
  );
}
