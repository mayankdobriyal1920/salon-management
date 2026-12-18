"use client";
/* eslint-disable @next/next/no-img-element -- service media are static assets / local uploads */

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import {
  CalendarDays,
  Image as ImageIcon,
  Info,
  Layers,
  Plus,
  Scissors,
  Settings2,
  SlidersHorizontal,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import "../../styles/add-service-modal.css";

export type ServiceType = "Single Service" | "Add-on" | "Package";

export interface NewServiceVariation {
  name: string;
  duration: number;
  price: number;
  popular: boolean;
  active: boolean;
}

export interface NewServiceValues {
  name: string;
  code: string;
  category: number;
  type: ServiceType;
  duration: number;
  active: boolean;
  description: string;
  price: number;
  variants: NewServiceVariation[];
  media: string[];
  photo: string;
  /** online booking, customer app, staff assignment, membership */
  settings: [boolean, boolean, boolean, boolean];
  staff: string;
  resource: string;
  buffer: number;
  notice: number;
  seo: string;
  keywords: string;
}

export interface AddServiceModalProps {
  defaultCode?: string;
  onClose: () => void;
  onSave: (values: NewServiceValues) => void;
}

const SECTIONS: Array<{ label: string; icon: LucideIcon }> = [
  { label: "Basic Details", icon: Settings2 },
  { label: "Pricing & Variations", icon: Layers },
  { label: "Staff Assignment", icon: Users },
  { label: "Online Booking", icon: CalendarDays },
  { label: "Media & SEO", icon: ImageIcon },
  { label: "More Settings", icon: SlidersHorizontal },
];

const CATEGORIES = [
  "Hair Services", "Skin & Beauty", "Spa & Wellness",
  "Nail Services", "Men's Grooming", "Packages", "Add-ons",
];

const QUICK_OPTIONS = [
  "Allow online booking",
  "Show in customer app",
  "Require staff assignment",
  "Include in membership",
];

const DEFAULT_IMAGE = "/services/photo-3.png";

export function AddServiceModal({ defaultCode = "", onClose, onSave }: AddServiceModalProps) {
  const [section, setSection] = useState(0);
  const [name, setName] = useState("");
  const [code, setCode] = useState(defaultCode);
  const [category, setCategory] = useState(1);
  const [type, setType] = useState<ServiceType>("Single Service");
  const [duration, setDuration] = useState("30");
  const [unit, setUnit] = useState("1");
  const [active, setActive] = useState(true);
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("0");
  const [variants, setVariants] = useState<NewServiceVariation[]>([]);
  const [media, setMedia] = useState<string[]>([]);
  const [settings, setSettings] = useState<[boolean, boolean, boolean, boolean]>([true, true, false, false]);
  const [staff, setStaff] = useState("");
  const [resource, setResource] = useState("");
  const [buffer, setBuffer] = useState("0");
  const [notice, setNotice] = useState("0");
  const [seo, setSeo] = useState("");
  const [keywords, setKeywords] = useState("");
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

  function toggleSetting(index: number) {
    setSettings((current) => {
      const next = [...current] as [boolean, boolean, boolean, boolean];
      next[index] = !next[index];
      return next;
    });
  }

  function onMediaChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).slice(0, 5 - media.length);
    files.forEach((file) => {
      if (!file.type.startsWith("image/")) return;
      const reader = new FileReader();
      reader.onload = () => setMedia((current) => (current.length < 5 ? [...current, String(reader.result)] : current));
      reader.readAsDataURL(file);
    });
  }

  function updateVariant(index: number, patch: Partial<NewServiceVariation>) {
    setVariants((current) => current.map((value, i) => (i === index ? { ...value, ...patch } : value)));
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const minutes = Number(duration) * Number(unit);
    if (!name.trim()) {
      setError("Enter a service name.");
      setSection(0);
      return;
    }
    if (!(minutes > 0)) {
      setError("Enter a duration of at least one minute.");
      setSection(0);
      return;
    }
    if (!(Number(price) >= 0)) {
      setError("Enter a valid base price.");
      setSection(1);
      return;
    }
    if (variants.some((value) => !value.name.trim() || !(value.duration > 0) || !(value.price >= 0))) {
      setError("Check variation names, durations and prices.");
      setSection(1);
      return;
    }
    onSave({
      name: name.trim(),
      code: code.trim(),
      category,
      type,
      duration: Math.round(minutes),
      active,
      description: description.trim(),
      price: Number(price),
      variants,
      media,
      photo: media[0] ?? DEFAULT_IMAGE,
      settings,
      staff: staff.trim(),
      resource: resource.trim(),
      buffer: Math.max(0, Number(buffer) || 0),
      notice: Math.max(0, Number(notice) || 0),
      seo: seo.trim(),
      keywords: keywords.trim(),
    });
  }

  function field(label: ReactNode, control: ReactNode, className = "") {
    return (
      <label className={`as-field ${className}`}>
        <span>{label}</span>
        {control}
      </label>
    );
  }

  const quickOptions = (indices: number[]) => (
    <div className="as-card">
      <h3>Quick Options</h3>
      {indices.map((index) => (
        <label className="as-check-row" key={QUICK_OPTIONS[index]} title={QUICK_OPTIONS[index]}>
          <input type="checkbox" checked={settings[index]} onChange={() => toggleSetting(index)} />
          <span>{QUICK_OPTIONS[index]}</span>
          <Info aria-hidden="true" />
        </label>
      ))}
    </div>
  );

  const mediaCard = (
    <div className="as-card">
      <h3 className="as-card-title">Service Media <Info aria-hidden="true" /></h3>
      <div className="as-media-list">
        {media.map((src, index) => (
          <span className="as-media-item" key={`${src}-${index}`}>
            <img src={src} alt="" />
            <button type="button" aria-label="Remove image" onClick={() => setMedia((current) => current.filter((_, i) => i !== index))}>
              <X aria-hidden="true" />
            </button>
          </span>
        ))}
        {media.length < 5 && (
          <label className="as-add-media">
            <Plus aria-hidden="true" />
            <span>Add Images<small>(Up to 5)</small></span>
            <input type="file" accept="image/*" multiple onChange={onMediaChange} aria-label="Add images" />
          </label>
        )}
      </div>
    </div>
  );

  return (
    <div className="as-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form ref={dialogRef} className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-title" onSubmit={onSubmit}>
        <header className="as-header">
          <span className="as-header-icon" aria-hidden="true"><Scissors /></span>
          <div className="as-heading">
            <h1 id="as-title">Add New Service</h1>
            <p>Create a new salon service, set pricing, duration and booking options.</p>
          </div>
          <button type="button" className="as-close" aria-label="Close" onClick={onClose}><X aria-hidden="true" /></button>
        </header>

        <div className="as-body">
          <nav className="as-menu" aria-label="New service sections">
            {SECTIONS.map(({ label, icon: Icon }, index) => (
              <button
                key={label}
                type="button"
                className={section === index ? "active" : ""}
                aria-pressed={section === index}
                onClick={() => { setSection(index); setError(null); }}
              >
                <Icon aria-hidden="true" /> {label}
              </button>
            ))}
          </nav>

          <div className="as-content">
            <h2>{SECTIONS[section].label}</h2>

            {section === 0 && (
              <>
                <div className="as-grid">
                  {field(<>Service Name <em>*</em></>, <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Enter service name" maxLength={75} required />)}
                  {field(<>Service Code <span className="as-optional">(Optional)</span></>, <input value={code} onChange={(event) => setCode(event.target.value)} placeholder="Auto-generated" />)}
                  {field(<>Category <em>*</em></>, (
                    <select value={category} onChange={(event) => setCategory(Number(event.target.value))}>
                      {CATEGORIES.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
                    </select>
                  ))}
                  <fieldset className="as-field as-type">
                    <legend>Service Type <em>*</em></legend>
                    <div>
                      {(["Single Service", "Add-on", "Package"] as ServiceType[]).map((option) => (
                        <label key={option} className="as-radio">
                          <input type="radio" name="newType" checked={type === option} onChange={() => setType(option)} />
                          {option}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="as-field">
                    <span>Duration <em>*</em></span>
                    <span className="as-duration">
                      <input type="number" min="0" step="any" value={duration} onChange={(event) => setDuration(event.target.value)} required />
                      <select value={unit} onChange={(event) => setUnit(event.target.value)} aria-label="Duration unit">
                        <option value="1">Minutes</option>
                        <option value="60">Hours</option>
                      </select>
                    </span>
                  </div>
                  <div className="as-field">
                    <span>Status</span>
                    <span className="as-status">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={active}
                        aria-label="Service status"
                        className={`as-switch ${active ? "on" : ""}`}
                        onClick={() => setActive(!active)}
                      ><span /></button>
                      <strong>{active ? "Active (Visible to customers)" : "Inactive (Hidden from customers)"}</strong>
                    </span>
                  </div>
                  <label className="as-field as-description">
                    <span>Description</span>
                    <textarea maxLength={250} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe this service…" />
                    <small className="as-counter">{description.length}/250</small>
                  </label>
                </div>
                <div className="as-cards">{mediaCard}{quickOptions([0, 1, 2, 3])}</div>
              </>
            )}

            {section === 1 && (
              <>
                {field(<>Base price (₹) <em>*</em></>, <input type="number" min="0" step="any" value={price} onChange={(event) => setPrice(event.target.value)} required />, "as-price-field")}
                <div className="as-subhead">
                  <h3>Variations</h3>
                  <button type="button" className="as-outline" onClick={() => setVariants([...variants, { name: "", duration: 30, price: 0, popular: false, active: true }])}>
                    <Plus aria-hidden="true" /> Add Variation
                  </button>
                </div>
                {variants.map((value, index) => (
                  <div className="as-variation" key={index}>
                    <input aria-label="Variation name" value={value.name} onChange={(event) => updateVariant(index, { name: event.target.value })} placeholder="Variation name" />
                    <input aria-label="Variation minutes" type="number" min="0" value={value.duration} onChange={(event) => updateVariant(index, { duration: Number(event.target.value) })} />
                    <input aria-label="Variation price" type="number" min="0" value={value.price} onChange={(event) => updateVariant(index, { price: Number(event.target.value) })} />
                    <button type="button" aria-label="Remove variation" onClick={() => setVariants(variants.filter((_, i) => i !== index))}><X aria-hidden="true" /></button>
                  </div>
                ))}
              </>
            )}

            {section === 2 && (
              <div className="as-stack">
                {field("Assigned staff", <input value={staff} onChange={(event) => setStaff(event.target.value)} placeholder="e.g. Neha" />)}
                {field("Room or equipment", <input value={resource} onChange={(event) => setResource(event.target.value)} placeholder="e.g. Room 1" />)}
                {quickOptions([2])}
              </div>
            )}

            {section === 3 && (
              <div className="as-stack">
                {quickOptions([0, 1])}
                {field("Buffer between appointments (minutes)", <input type="number" min="0" value={buffer} onChange={(event) => setBuffer(event.target.value)} />)}
                {field("Minimum notice (hours)", <input type="number" min="0" value={notice} onChange={(event) => setNotice(event.target.value)} />)}
              </div>
            )}

            {section === 4 && (
              <div className="as-stack">
                {mediaCard}
                {field("SEO title", <input value={seo} onChange={(event) => setSeo(event.target.value)} placeholder="Page title for online booking" />)}
                {field("Keywords", <input value={keywords} onChange={(event) => setKeywords(event.target.value)} placeholder="comma, separated, keywords" />)}
              </div>
            )}

            {section === 5 && quickOptions([0, 1, 2, 3])}

            {error && <p className="as-error" role="alert">{error}</p>}
          </div>
        </div>

        <footer className="as-footer">
          <button type="button" className="as-cancel" onClick={onClose}>Cancel</button>
          <button type="submit" className="as-save">Save Service</button>
        </footer>
      </form>
    </div>
  );
}

export default AddServiceModal;
