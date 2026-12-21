"use client";
/* eslint-disable @next/next/no-img-element -- photo preview is a data URL */

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Camera, Layers, X } from "lucide-react";
import { ApiRequestError } from "@/lib/auth-client";
import "../../styles/add-bundle-modal.css";

/** A salon service offered for selection inside the bundle form. */
export interface BundleServiceOption {
  id: string;
  name: string;
  price: number;
  durationMinutes: number;
}

export interface NewBundleValues {
  name: string;
  price: number;
  description: string;
  active: boolean;
  /** Selected photo file — uploaded to the API (stored in Cloudflare R2). */
  imageFile?: File;
  /** Edit mode: true when the existing photo was removed (no new file). */
  removeImage?: boolean;
  /** Ids of the included services (at least one). */
  serviceIds: string[];
}

/** Pre-filled values for editing an existing bundle. */
export interface BundleInitialValues {
  name: string;
  price: number;
  description: string;
  active: boolean;
  /** Current photo URL (R2), if any — shown as the initial preview. */
  imageUrl?: string | null;
  /** Ids of the currently included services. */
  serviceIds: string[];
}

export interface AddBundleModalProps {
  /** The salon's services the bundle can include. */
  services: BundleServiceOption[];
  onClose: () => void;
  /** Persists the bundle (create or update); throws on API failure. */
  onSave: (values: NewBundleValues) => Promise<void> | void;
  /** Omit to create a new bundle; pass to edit an existing one. */
  initial?: BundleInitialValues;
}

/** Human-readable message from an API failure (field errors first). */
function errorText(err: unknown): string {
  if (err instanceof ApiRequestError && err.body && typeof err.body === "object") {
    const fieldErrors = (err.body as { fieldErrors?: Record<string, string> }).fieldErrors;
    const first = fieldErrors && Object.values(fieldErrors)[0];
    if (first) return first;
  }
  return err instanceof Error && err.message
    ? err.message
    : "Could not save the bundle. Please try again.";
}

function inr(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

export function AddBundleModal({ services, onClose, onSave, initial }: AddBundleModalProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [price, setPrice] = useState(initial ? String(initial.price) : "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [active, setActive] = useState(initial?.active ?? true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(initial?.serviceIds ?? []),
  );
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | undefined>(
    initial?.imageUrl ?? undefined,
  );
  // Edit mode: the existing photo was removed and no new file was chosen.
  const [existingImageRemoved, setExistingImageRemoved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dialogRef = useRef<HTMLFormElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLElement>("input:not([type=hidden])")?.focus();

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

  // Live numbers for the price hint and the services summary.
  const selectedServices = services.filter((service) => selectedIds.has(service.id));
  const individualTotal = selectedServices.reduce((sum, s) => sum + s.price, 0);
  const totalMinutes = selectedServices.reduce((sum, s) => sum + s.durationMinutes, 0);
  const savings = individualTotal - Number(price || 0);

  function toggleService(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function onImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    // Data URL is only a local preview; the file itself is what gets uploaded.
    const reader = new FileReader();
    reader.onload = () => setImagePreview(String(reader.result));
    reader.readAsDataURL(file);
  }

  function removeImage() {
    setImageFile(null);
    setImagePreview(undefined);
    // Editing with an existing photo: flag it so the API clears it.
    if (initial?.imageUrl) setExistingImageRemoved(true);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (!name.trim()) {
      setError("Enter a bundle name.");
      return;
    }
    if (price.trim() === "" || !(Number(price) >= 0)) {
      setError("Enter a valid price.");
      return;
    }
    if (selectedIds.size === 0) {
      setError("Select at least one service for the bundle.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        price: Number(price),
        description: description.trim(),
        active,
        imageFile: imageFile ?? undefined,
        removeImage: !imageFile && existingImageRemoved,
        serviceIds: [...selectedIds],
      });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="nb-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form ref={dialogRef} className="nb-dialog" role="dialog" aria-modal="true" aria-labelledby="nb-title" onSubmit={onSubmit}>
        <header className="nb-header">
          <span className="nb-header-icon" aria-hidden="true"><Layers /></span>
          <div className="nb-heading">
            <h1 id="nb-title">{initial ? "Edit Service Bundle" : "Create New Service Bundle"}</h1>
            <p>
              {initial
                ? "Update this bundle's services and pricing."
                : "Group services into a combo package with special pricing."}
            </p>
          </div>
          <button type="button" className="nb-close" aria-label="Close" onClick={onClose}><X aria-hidden="true" /></button>
        </header>

        <div className="nb-body">
          <label className="nb-field">
            <span>Bundle Name <em>*</em></span>
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Bridal Glow Package" maxLength={120} required />
          </label>

          <label className="nb-field">
            <span>Bundle Price (₹) <em>*</em></span>
            <input type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="0" required />
            {individualTotal > 0 && (
              <small className={`nb-savings-hint ${savings > 0 ? "good" : savings < 0 ? "over" : ""}`}>
                Individual total {inr(individualTotal)}
                {savings > 0
                  ? ` · customers save ${inr(savings)} (${Math.round((savings / individualTotal) * 100)}%)`
                  : savings < 0
                    ? " · above the individual total"
                    : ""}
              </small>
            )}
          </label>

          <div className="nb-field">
            <span>
              Services <em>*</em>
              {selectedIds.size > 0 && (
                <span className="nb-count"> ({selectedIds.size} selected)</span>
              )}
            </span>
            <div className="nb-service-list" role="group" aria-label="Included services">
              {services.length === 0 ? (
                <p className="nb-service-empty">No services yet — add services first, then bundle them.</p>
              ) : (
                services.map((service) => (
                  <label className="nb-service-row" key={service.id}>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(service.id)}
                      onChange={() => toggleService(service.id)}
                      aria-label={`Include ${service.name}`}
                    />
                    <span className="nb-service-name">{service.name}</span>
                    <span className="nb-service-meta">{service.durationMinutes} min · {inr(service.price)}</span>
                  </label>
                ))
              )}
            </div>
            {selectedServices.length > 0 && (
              <small className="nb-services-summary">
                {selectedServices.length} service{selectedServices.length > 1 ? "s" : ""} · {totalMinutes} min · {inr(individualTotal)}
              </small>
            )}
          </div>

          <label className="nb-field">
            <span>Description <span className="nb-optional">(Optional)</span></span>
            <textarea maxLength={250} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Briefly describe this bundle…" />
            <small className="nb-counter">{description.length}/250</small>
          </label>

          <div className="nb-photo-row">
            <span className="nb-photo">
              {imagePreview
                ? <img src={imagePreview} alt="Bundle photo preview" />
                : <span className="nb-photo-empty"><Layers aria-hidden="true" /></span>}
            </span>
            <div className="nb-photo-actions">
              <label className="nb-photo-btn" title="Choose bundle photo">
                <Camera aria-hidden="true" /> {imageFile || (initial?.imageUrl && !existingImageRemoved) ? "Change Photo" : "Add Photo"}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onImageChange} aria-label="Choose bundle photo" />
              </label>
              {(imageFile || (initial?.imageUrl && !existingImageRemoved)) && (
                <button type="button" className="nb-photo-remove" onClick={removeImage}>
                  <X aria-hidden="true" /> Remove
                </button>
              )}
              <small>Optional · JPEG, PNG or WebP · up to 5 MB</small>
            </div>
          </div>

          <div className="nb-status-row">
            <button
              type="button"
              role="switch"
              aria-checked={active}
              aria-label="Bundle status"
              className={`nb-switch ${active ? "on" : ""}`}
              onClick={() => setActive(!active)}
            ><span /></button>
            <strong>{active ? "Active (Visible to customers)" : "Inactive (Hidden from customers)"}</strong>
          </div>

          {error && <p className="nb-error" role="alert">{error}</p>}
        </div>

        <footer className="nb-footer">
          <button type="button" className="nb-cancel" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="nb-save" disabled={saving}>{saving ? "Saving…" : initial ? "Save Changes" : "Create Bundle"}</button>
        </footer>
      </form>
    </div>
  );
}

export default AddBundleModal;