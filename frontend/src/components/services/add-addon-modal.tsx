"use client";
/* eslint-disable @next/next/no-img-element -- media previews are static assets / data URLs */

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import {
  Check,
  Info,
  Plus,
  Scissors,
  Settings2,
  Sparkles,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import "../../styles/add-addon-modal.css";

export interface NewAddonValues {
  name: string;
  code: string;
  category: number;
  price: number;
  duration: number;
  active: boolean;
  description: string;
  media: string[];
  /** online booking, customer app, popular, multiple services */
  settings: [boolean, boolean, boolean, boolean];
  links: number[];
}

export interface AddAddonModalProps {
  categories: string[];
  services: string[];
  defaultCode?: string;
  onClose: () => void;
  onSave: (values: NewAddonValues) => void;
}

const SECTIONS: Array<{ label: string; icon: LucideIcon }> = [
  { label: "Basic Details", icon: Settings2 },
  { label: "Applicable Services", icon: Scissors },
  { label: "More Settings", icon: Users },
];

const SETTING_LABELS = [
  "Show in online booking",
  "Show in customer app",
  "Mark as popular",
  "Allow with multiple services",
];

export function AddAddonModal({
  categories,
  services,
  defaultCode = "",
  onClose,
  onSave,
}: AddAddonModalProps) {
  const [section, setSection] = useState(0);
  const [name, setName] = useState("");
  const [code, setCode] = useState(defaultCode);
  const [category, setCategory] = useState(0);
  const [price, setPrice] = useState("0");
  const [duration, setDuration] = useState("15");
  const [unit, setUnit] = useState("1");
  const [active, setActive] = useState(true);
  const [description, setDescription] = useState("");
  const [media, setMedia] = useState<string[]>([]);
  const [settings, setSettings] = useState<[boolean, boolean, boolean, boolean]>([true, true, false, true]);
  const [links, setLinks] = useState<number[]>([]);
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

  function toggleLink(index: number) {
    setLinks((current) => current.includes(index) ? current.filter((value) => value !== index) : [...current, index]);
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

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const minutes = Number(duration) * Number(unit);
    if (!name.trim()) {
      setError("Enter an add-on name.");
      setSection(0);
      return;
    }
    if (!(minutes > 0)) {
      setError("Enter a duration of at least one minute.");
      setSection(0);
      return;
    }
    if (!(Number(price) >= 0)) {
      setError("Enter a valid price.");
      setSection(0);
      return;
    }
    onSave({
      name: name.trim(),
      code: code.trim(),
      category,
      price: Number(price),
      duration: Math.round(minutes),
      active,
      description: description.trim(),
      media,
      settings,
      links,
    });
  }

  function field(label: ReactNode, control: ReactNode, className = "") {
    return <label className={`ad-field ${className}`}><span>{label}</span>{control}</label>;
  }

  const mediaCard = (
    <div className="ad-card">
      <h3 className="ad-with-info">Add-on Media <Info aria-hidden="true" /></h3>
      <div className="ad-media-list">
        {media.map((src, index) => (
          <span className="ad-media-item" key={`${src}-${index}`}>
            <img src={src} alt="" />
            <button type="button" aria-label="Remove image" onClick={() => setMedia((current) => current.filter((_, i) => i !== index))}>
              <X aria-hidden="true" />
            </button>
          </span>
        ))}
        {media.length < 5 && (
          <label className="ad-add-media">
            <Plus aria-hidden="true" />
            <span>Add Image<small>(Up to 5)</small></span>
            <input type="file" accept="image/*" multiple onChange={onMediaChange} aria-label="Add images" />
          </label>
        )}
      </div>
    </div>
  );

  const settingsCard = (
    <div className="ad-card">
      <h3>Add-on Settings</h3>
      {SETTING_LABELS.map((label, index) => (
        <label className="ad-setting" key={label}>
          <input type="checkbox" checked={settings[index]} onChange={() => toggleSetting(index)} />
          <span>{label}</span><Info aria-hidden="true" />
        </label>
      ))}
    </div>
  );

  return (
    <div className="ad-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form ref={dialogRef} className="ad-dialog" role="dialog" aria-modal="true" aria-labelledby="ad-title" onSubmit={onSubmit}>
        <header className="ad-header">
          <span className="ad-header-icon" aria-hidden="true"><Sparkles /></span>
          <div className="ad-heading">
            <h1 id="ad-title">Add New Add-on</h1>
            <p>Create an add-on service with pricing, duration and booking options.</p>
          </div>
          <button type="button" className="ad-close" aria-label="Close" onClick={onClose}><X aria-hidden="true" /></button>
        </header>

        <div className="ad-body">
          <nav className="ad-menu" aria-label="New add-on sections">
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

          <div className="ad-content">
            <h2>{SECTIONS[section].label}</h2>

            {section === 0 && (
              <>
                <div className="ad-grid">
                  {field(<>Add-on Name <em>*</em></>, <input value={name} onChange={(event) => { setName(event.target.value); setError(null); }} placeholder="e.g. Hair Serum" maxLength={70} required />)}
                  {field("Add-on Code (Optional)", <input value={code} onChange={(event) => setCode(event.target.value)} placeholder="Auto-generated" maxLength={32} />)}
                  {field(<>Category <em>*</em></>, (
                    <span className="ad-select-wrap">
                      <Scissors aria-hidden="true" />
                      <select value={category} onChange={(event) => setCategory(Number(event.target.value))}>
                        {categories.map((label, index) => <option key={label} value={index}>{label} Add-on</option>)}
                      </select>
                    </span>
                  ))}
                  {field(<>Price (₹) <em>*</em></>, <input type="number" min="0" value={price} onChange={(event) => setPrice(event.target.value)} required />)}
                  <div className="ad-field">
                    <span>Duration <em>*</em></span>
                    <span className="ad-duration">
                      <input type="number" min="0" step="any" value={duration} onChange={(event) => setDuration(event.target.value)} required />
                      <select value={unit} onChange={(event) => setUnit(event.target.value)} aria-label="Duration unit">
                        <option value="1">Minutes</option>
                        <option value="60">Hours</option>
                      </select>
                    </span>
                  </div>
                  <div className="ad-field">
                    <span>Status</span>
                    <span className="ad-status">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={active}
                        aria-label="Add-on status"
                        className={`ad-switch ${active ? "on" : ""}`}
                        onClick={() => setActive(!active)}
                      ><span /></button>
                      <strong>{active ? "Active (Visible to customers)" : "Inactive (Hidden from customers)"}</strong>
                    </span>
                  </div>
                  <label className="ad-field ad-description">
                    <span>Description</span>
                    <textarea maxLength={250} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe this add-on…" />
                    <small className="ad-counter">{description.length}/250</small>
                  </label>
                </div>
                <div className="ad-cards">{mediaCard}{settingsCard}</div>
              </>
            )}

            {section === 1 && (
              <div className="ad-card">
                <h3>Applicable Services</h3>
                <p className="ad-note">Select the main services this add-on can be offered with.</p>
                <div className="ad-links">
                  {services.map((label, index) => (
                    <label className="ad-setting" key={label}>
                      <input type="checkbox" checked={links.includes(index)} onChange={() => toggleLink(index)} />
                      <span>{label}</span>
                      <Check aria-hidden="true" />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {section === 2 && (
              <div className="ad-stack">
                {settingsCard}
                <div className="ad-card">
                  <h3>Status</h3>
                  <label className="ad-setting">
                    <input type="checkbox" checked={active} onChange={() => setActive(!active)} />
                    <span>Active (visible to customers)</span><Info aria-hidden="true" />
                  </label>
                  <p className="ad-note">Add-on code: {code || "Auto-generated"}</p>
                </div>
              </div>
            )}

            {error && <p className="ad-error" role="alert">{error}</p>}
          </div>
        </div>

        <footer className="ad-footer">
          <button type="button" className="ad-cancel" onClick={onClose}>Cancel</button>
          <button type="submit" className="ad-save"><Plus aria-hidden="true" /> Add Add-on</button>
        </footer>
      </form>
    </div>
  );
}

export default AddAddonModal;
