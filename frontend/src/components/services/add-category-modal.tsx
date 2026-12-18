"use client";
/* eslint-disable @next/next/no-img-element -- uploaded preview is a data URL */

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import {
  CalendarDays,
  Crown,
  Layers,
  Plus,
  Smartphone,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import "../../styles/add-category-modal.css";

export type CategoryFlags = [boolean, boolean, boolean, boolean, boolean];

export interface NewCategoryValues {
  name: string;
  code: string;
  description: string;
  image?: string;
  flags: CategoryFlags;
}

export interface AddCategoryModalProps {
  existing: Array<{ name: string; code: string }>;
  defaultCode?: string;
  defaultImage?: string;
  onClose: () => void;
  onSave: (values: NewCategoryValues) => void;
}

const SETTINGS: Array<{ label: string; icon: LucideIcon }> = [
  { label: "Show in Online Booking", icon: CalendarDays },
  { label: "Show in Customer App", icon: Smartphone },
  { label: "Require Staff Assignment", icon: Users },
  { label: "Include in Memberships", icon: Crown },
  { label: "Allow in Packages", icon: Layers },
];

export function AddCategoryModal({
  existing,
  defaultCode = "",
  defaultImage,
  onClose,
  onSave,
}: AddCategoryModalProps) {
  const [name, setName] = useState("");
  const [code, setCode] = useState(defaultCode);
  const [description, setDescription] = useState("");
  const [image, setImage] = useState<string | undefined>(defaultImage);
  const [flags, setFlags] = useState<CategoryFlags>([true, true, false, true, true]);
  const [error, setError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLFormElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLElement>("input:not([type=hidden]), textarea")?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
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

  function toggleFlag(index: number) {
    setFlags((current) => {
      const next = [...current] as CategoryFlags;
      next[index] = !next[index];
      return next;
    });
  }

  function onImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024 || !["image/jpeg", "image/png"].includes(file.type)) {
      event.target.value = "";
      setFileError("Choose a JPG or PNG up to 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { setImage(String(reader.result)); setFileError(null); };
    reader.readAsDataURL(file);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedCode = code.trim();
    if (!trimmedName) {
      setError("Enter a category name.");
      return;
    }
    if (trimmedName.toLowerCase() === "add-ons") {
      setError("Choose a unique category name.");
      return;
    }
    if (existing.some((item) =>
      item.name.toLowerCase() === trimmedName.toLowerCase() ||
      (trimmedCode && item.code.toLowerCase() === trimmedCode.toLowerCase())
    )) {
      setError("Choose a unique name and code.");
      return;
    }
    onSave({
      name: trimmedName,
      code: trimmedCode,
      description: description.trim(),
      image,
      flags,
    });
  }

  function field(label: ReactNode, control: ReactNode, className = "") {
    return <label className={`ac-field ${className}`}><span>{label}</span>{control}</label>;
  }

  return (
    <div className="ac-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form ref={dialogRef} className="ac-dialog" role="dialog" aria-modal="true" aria-labelledby="ac-title" onSubmit={onSubmit}>
        <header className="ac-header">
          <span className="ac-header-icon" aria-hidden="true"><Layers /></span>
          <div className="ac-heading">
            <h1 id="ac-title">Add New Category</h1>
            <p>Create a service category to organize related services.</p>
          </div>
          <button type="button" className="ac-close" aria-label="Close" onClick={onClose}><X aria-hidden="true" /></button>
        </header>

        <div className="ac-content">
          <div className="ac-top">
            <label className={`ac-upload ${image ? "has-image" : ""}`}>
              {image ? <img src={image} alt="Category preview" /> : (
                <span className="ac-upload-empty">
                  <Plus aria-hidden="true" />
                  <strong>Add Category Image</strong>
                  <small>JPG, PNG (Max 2 MB)</small>
                </span>
              )}
              <input type="file" accept="image/jpeg,image/png" onChange={onImageChange} aria-label="Upload category image" />
            </label>

            <div className="ac-fields">
              {field(<>Category Name <em>*</em></>, <input value={name} onChange={(event) => { setName(event.target.value); setError(null); }} maxLength={70} placeholder="e.g. Hair Services" required />)}
              {field("Category Code (Optional)", <input value={code} onChange={(event) => { setCode(event.target.value); setError(null); }} maxLength={32} placeholder="Auto-generated" />)}
              <label className="ac-field ac-description">
                <span>Description</span>
                <textarea maxLength={250} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe this category…" />
                <small className="ac-counter">{description.length}/250</small>
              </label>
            </div>
          </div>

          <div className="ac-settings">
            <h2>Category Settings</h2>
            {SETTINGS.map(({ label, icon: Icon }, index) => (
              <div className="ac-setting-row" key={label}>
                <span className="ac-setting-icon"><Icon aria-hidden="true" /></span>
                <strong>{label}</strong>
                <button
                  type="button"
                  role="switch"
                  aria-checked={flags[index]}
                  aria-label={label}
                  className={`ac-switch ${flags[index] ? "on" : ""}`}
                  onClick={() => toggleFlag(index)}
                ><span /></button>
              </div>
            ))}
          </div>

          {(error || fileError) && <p className="ac-error" role="alert">{error || fileError}</p>}
        </div>

        <footer className="ac-footer">
          <button type="button" className="ac-cancel" onClick={onClose}>Cancel</button>
          <button type="submit" className="ac-save"><Plus aria-hidden="true" /> Add Category</button>
        </footer>
      </form>
    </div>
  );
}

export default AddCategoryModal;
