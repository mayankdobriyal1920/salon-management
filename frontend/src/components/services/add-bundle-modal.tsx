"use client";
/* eslint-disable @next/next/no-img-element -- thumbnails are static assets / data URLs */

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import {
  CalendarCheck,
  Crown,
  GripVertical,
  Image as ImageIcon,
  Info,
  Layers,
  LayoutGrid,
  Plus,
  SlidersHorizontal,
  Tag,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import "../../styles/add-bundle-modal.css";

export interface BundleServiceLine {
  name: string;
  duration: number;
  price: number;
  included: boolean;
  image: string;
}

export interface NewBundleValues {
  name: string;
  code: string;
  category: number;
  active: boolean;
  description: string;
  lines: BundleServiceLine[];
  price: number;
  validity: string;
  bookingType: string;
  maxBookings: string;
  /** show savings, partial booking, tax on bundle price */
  pricingOptions: [boolean, boolean, boolean];
  media: string[];
  online: boolean;
  staff: boolean;
}

export interface AddBundleModalProps {
  categories: string[];
  serviceOptions: BundleServiceLine[];
  defaultCode?: string;
  onClose: () => void;
  onSave: (values: NewBundleValues) => void;
}

const STEPS: Array<{ label: string; icon: LucideIcon }> = [
  { label: "Basic Details", icon: Layers },
  { label: "Services", icon: LayoutGrid },
  { label: "Pricing & Discounts", icon: Tag },
  { label: "Validity & Rules", icon: CalendarCheck },
  { label: "Media & Display", icon: ImageIcon },
  { label: "More Settings", icon: SlidersHorizontal },
];

const VALIDITY = ["No Expiry", "30 days", "60 days", "90 days", "1 year"];
const BOOKING_TYPES = ["All on Same Day", "Multiple Days"];
const MAX_BOOKINGS = ["1 per day", "1 per week", "1 per month", "Unlimited"];

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

export function AddBundleModal({
  categories,
  serviceOptions,
  defaultCode = "",
  onClose,
  onSave,
}: AddBundleModalProps) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [code, setCode] = useState(defaultCode);
  const [category, setCategory] = useState(0);
  const [active, setActive] = useState(true);
  const [description, setDescription] = useState("");
  const [lines, setLines] = useState<BundleServiceLine[]>(() => serviceOptions.slice(0, 5).map((line) => ({ ...line, included: true })));
  const [price, setPrice] = useState("0");
  const [validity, setValidity] = useState(VALIDITY[0]);
  const [bookingType, setBookingType] = useState(BOOKING_TYPES[0]);
  const [maxBookings, setMaxBookings] = useState(MAX_BOOKINGS[0]);
  const [pricingOptions, setPricingOptions] = useState<[boolean, boolean, boolean]>([true, false, false]);
  const [media, setMedia] = useState<string[]>([]);
  const [online, setOnline] = useState(true);
  const [staff, setStaff] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLFormElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea")?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      restoreFocusRef.current?.focus?.();
    };
  }, [onClose]);

  const total = useMemo(() => lines.filter((line) => line.included).reduce((sum, line) => sum + line.price, 0), [lines]);
  const savings = total - Number(price || 0);
  const savingsPercent = total ? Math.round((savings / total) * 100) : 0;

  function updateLine(index: number, patch: Partial<BundleServiceLine>) {
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  function addLines() {
    const next = serviceOptions.find((option) => !lines.some((line) => line.name === option.name));
    if (!next) { setError("All available services have already been added."); return; }
    setLines([...lines, { ...next, included: true }]);
  }

  function toggleOption(index: number) {
    setPricingOptions((current) => {
      const next = [...current] as [boolean, boolean, boolean];
      next[index] = !next[index];
      return next;
    });
  }

  function onPhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setMedia([String(reader.result)]);
    reader.readAsDataURL(file);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) { setError("Enter a bundle name."); setStep(0); return; }
    if (!code.trim()) { setError("Enter a bundle code."); setStep(0); return; }
    if (!(Number(price) >= 0)) { setError("Enter a valid bundle price."); setStep(2); return; }
    onSave({
      name: name.trim(),
      code: code.trim(),
      category,
      active,
      description: description.trim(),
      lines,
      price: Number(price),
      validity,
      bookingType,
      maxBookings,
      pricingOptions,
      media,
      online,
      staff,
    });
  }

  function field(label: ReactNode, control: ReactNode, className = "") {
    return <label className={`nb-field ${className}`}><span>{label}</span>{control}</label>;
  }

  const serviceTable = (
    <div className="nb-card">
      <div className="nb-card-head">
        <h3 className="nb-with-info">Bundle Services <Info aria-hidden="true" /></h3>
        <button type="button" className="nb-outline" onClick={addLines}><Plus aria-hidden="true" /> Add Services</button>
      </div>
      <div className="nb-table-wrap">
        <table className="nb-line-table">
          <thead>
            <tr>
              <th className="nb-check">
                <input
                  type="checkbox"
                  aria-label="Select all services"
                  checked={lines.length > 0 && lines.every((line) => line.included)}
                  onChange={(event) => setLines(lines.map((line) => ({ ...line, included: event.target.checked })))}
                />
              </th>
              <th>Service Name</th><th>Duration</th><th>Individual Price (₹)</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, index) => (
              <tr key={`${line.name}-${index}`}>
                <td className="nb-check">
                  <input type="checkbox" aria-label={`Include ${line.name}`} checked={line.included} onChange={(event) => updateLine(index, { included: event.target.checked })} />
                </td>
                <td><div className="nb-service"><img src={line.image} alt="" /><strong>{line.name}</strong></div></td>
                <td>{line.duration} min</td>
                <td>{money(line.price)}</td>
                <td>
                  <div className="nb-line-actions">
                    <button type="button" aria-label="Reorder service" title="Reorder"><GripVertical aria-hidden="true" /></button>
                    <button type="button" aria-label={`Remove ${line.name}`} onClick={() => setLines(lines.filter((_, i) => i !== index))}><Trash2 aria-hidden="true" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  const pricingCard = (
    <div className="nb-card">
      <h3>Bundle Pricing</h3>
      <div className="nb-calc"><span>Total (Individual)</span><strong>{money(total)}</strong></div>
      <label className="nb-field">
        <span>Bundle Price <em>*</em></span>
        <input type="number" min="0" value={price} onChange={(event) => setPrice(event.target.value)} required />
      </label>
      <div className="nb-calc">
        <span>Savings</span>
        <strong className={`nb-savings ${savings < 0 ? "over" : ""}`}>{savings < 0 ? "Above total" : `${money(savings)} (${savingsPercent}%)`}</strong>
      </div>
    </div>
  );

  const pricingOptionsCard = (
    <div className="nb-card">
      <h3 className="nb-with-info">Pricing Options <Info aria-hidden="true" /></h3>
      {["Show savings % to customers", "Allow partial booking of services", "Apply tax on bundle price"].map((label, index) => (
        <label className="nb-check-row" key={label}>
          <input type="checkbox" checked={pricingOptions[index]} onChange={() => toggleOption(index)} />
          <span>{label}</span>
        </label>
      ))}
    </div>
  );

  return (
    <div className="nb-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form ref={dialogRef} className="nb-dialog" role="dialog" aria-modal="true" aria-labelledby="nb-title" onSubmit={onSubmit}>
        <header className="nb-header">
          <span className="nb-header-icon" aria-hidden="true"><Layers /></span>
          <div className="nb-heading">
            <h1 id="nb-title">Create New Service Bundle</h1>
            <p>Create a combo package by grouping multiple services with special pricing.</p>
          </div>
          <button type="button" className="nb-close" aria-label="Close" onClick={onClose}><X aria-hidden="true" /></button>
        </header>

        <div className="nb-body">
          <nav className="nb-steps" aria-label="Bundle sections">
            {STEPS.map(({ label, icon: Icon }, index) => (
              <button
                key={label}
                type="button"
                className={step === index ? "active" : ""}
                aria-pressed={step === index}
                onClick={() => { setStep(index); setError(null); }}
              >
                <Icon aria-hidden="true" /> {label}
              </button>
            ))}
          </nav>

          <div className="nb-content">
            {step === 0 && (
              <>
                <h2>Basic Details</h2>
                <div className="nb-grid">
                  {field(<>Bundle Name <em>*</em></>, <input value={name} onChange={(event) => { setName(event.target.value); setError(null); }} placeholder="e.g. Bridal Glow Package" maxLength={65} required />)}
                  {field(<>Bundle Code <em>*</em></>, <input value={code} onChange={(event) => { setCode(event.target.value); setError(null); }} maxLength={32} required />)}
                  {field(<>Category <em>*</em></>, (
                    <span className="nb-select-wrap">
                      <Crown aria-hidden="true" />
                      <select value={category} onChange={(event) => setCategory(Number(event.target.value))}>
                        {categories.map((label, index) => <option key={label} value={index}>{label}</option>)}
                      </select>
                    </span>
                  ))}
                  <div className="nb-field">
                    <span>Status</span>
                    <span className="nb-status">
                      <button type="button" role="switch" aria-checked={active} aria-label="Bundle status" className={`nb-switch ${active ? "on" : ""}`} onClick={() => setActive(!active)}><span /></button>
                      <strong>{active ? "Active (Visible to customers)" : "Inactive (Hidden from customers)"}</strong>
                    </span>
                  </div>
                  <label className="nb-field nb-description">
                    <span>Description</span>
                    <textarea maxLength={250} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe this bundle…" />
                    <small className="nb-counter">{description.length}/250</small>
                  </label>
                </div>
                <div className="nb-split">{serviceTable}<div className="nb-side">{pricingCard}{pricingOptionsCard}</div></div>
                <div className="nb-card">
                  <h3>Validity &amp; Booking Rules</h3>
                  <div className="nb-rules">
                    <label className="nb-field"><span>Validity</span><select value={validity} onChange={(event) => setValidity(event.target.value)}>{VALIDITY.map((option) => <option key={option}>{option}</option>)}</select></label>
                    <label className="nb-field"><span>Booking Type</span><select value={bookingType} onChange={(event) => setBookingType(event.target.value)}>{BOOKING_TYPES.map((option) => <option key={option}>{option}</option>)}</select></label>
                    <label className="nb-field"><span>Max Bookings per Customer</span><select value={maxBookings} onChange={(event) => setMaxBookings(event.target.value)}>{MAX_BOOKINGS.map((option) => <option key={option}>{option}</option>)}</select></label>
                  </div>
                </div>
              </>
            )}

            {step === 1 && serviceTable}

            {step === 2 && <div className="nb-two-col">{pricingCard}{pricingOptionsCard}</div>}

            {step === 3 && (
              <div className="nb-card">
                <h3>Validity &amp; Booking Rules</h3>
                <div className="nb-rules">
                  <label className="nb-field"><span>Validity</span><select value={validity} onChange={(event) => setValidity(event.target.value)}>{VALIDITY.map((option) => <option key={option}>{option}</option>)}</select></label>
                  <label className="nb-field"><span>Booking Type</span><select value={bookingType} onChange={(event) => setBookingType(event.target.value)}>{BOOKING_TYPES.map((option) => <option key={option}>{option}</option>)}</select></label>
                  <label className="nb-field"><span>Max Bookings per Customer</span><select value={maxBookings} onChange={(event) => setMaxBookings(event.target.value)}>{MAX_BOOKINGS.map((option) => <option key={option}>{option}</option>)}</select></label>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="nb-card">
                <h3>Media &amp; Display</h3>
                <div className="nb-media-preview">
                  {media[0] ? <img src={media[0]} alt="Bundle preview" /> : <span className="nb-media-empty"><ImageIcon aria-hidden="true" /> No photo</span>}
                  <label className="nb-photo-btn">
                    Bundle photo
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onPhotoChange} aria-label="Upload bundle photo" />
                  </label>
                  <button type="button" className="nb-outline" onClick={() => setMedia([])}>Remove photo</button>
                </div>
              </div>
            )}

            {step === 5 && (
              <div className="nb-card">
                <h3>More Settings</h3>
                <label className="nb-check-row"><input type="checkbox" checked={online} onChange={() => setOnline(!online)} /><span>Allow online booking</span></label>
                <label className="nb-check-row"><input type="checkbox" checked={staff} onChange={() => setStaff(!staff)} /><span>Require staff assignment</span></label>
              </div>
            )}

            {error && <p className="nb-error" role="alert">{error}</p>}
          </div>
        </div>

        <footer className="nb-footer">
          <button type="button" className="nb-cancel" onClick={onClose}>Cancel</button>
          <button type="submit" className="nb-save">Create Bundle</button>
        </footer>
      </form>
    </div>
  );
}

export default AddBundleModal;
