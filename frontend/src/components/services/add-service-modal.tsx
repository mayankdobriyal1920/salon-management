"use client";
/* eslint-disable @next/next/no-img-element -- photo preview is a data URL */

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Camera, Globe, Scissors, X } from "lucide-react";
import { ApiRequestError } from "@/lib/auth-client";
import type { ServiceCategoryPrices } from "@/store/servicesStore";
import "../../styles/add-service-modal.css";

export interface NewServiceValues {
  name: string;
  price: number;
  /** Duration in minutes. */
  duration: number;
  description: string;
  active: boolean;
  /** Selected photo file — uploaded to the API (stored in Cloudflare R2). */
  imageFile?: File;
  /** Edit mode: true when the existing photo was removed (no new file). */
  removeImage?: boolean;
  /** Optional Women/Men/Child prices; only categories the user filled in. */
  categoryPrices: ServiceCategoryPrices;
}

/** Pre-filled values for editing an existing service. */
export interface ServiceInitialValues {
  name: string;
  price: number;
  /** Duration in minutes. */
  duration: number;
  description: string;
  active: boolean;
  /** Current photo URL (R2), if any — shown as the initial preview. */
  imageUrl?: string | null;
  /** Existing Women/Men/Child prices, if any. */
  categoryPrices?: ServiceCategoryPrices;
}

export interface AddServiceModalProps {
  onClose: () => void;
  /** Persists the service (create or update); throws on API failure. */
  onSave: (values: NewServiceValues) => Promise<void> | void;
  /** Omit to create a new service; pass to edit an existing one. */
  initial?: ServiceInitialValues;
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
    : "Could not save the service. Please try again.";
}

export function AddServiceModal({ onClose, onSave, initial }: AddServiceModalProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [price, setPrice] = useState(
    initial ? String(initial.price) : "",
  );
  const [duration, setDuration] = useState(
    initial ? String(initial.duration) : "30",
  );
  const [description, setDescription] = useState(initial?.description ?? "");
  const [active, setActive] = useState(initial?.active ?? true);
  // Optional Women/Men/Child prices; blank means "use the base price".
  const [womenPrice, setWomenPrice] = useState(
    initial?.categoryPrices?.women != null ? String(initial.categoryPrices.women) : "",
  );
  const [menPrice, setMenPrice] = useState(
    initial?.categoryPrices?.men != null ? String(initial.categoryPrices.men) : "",
  );
  const [childPrice, setChildPrice] = useState(
    initial?.categoryPrices?.child != null ? String(initial.categoryPrices.child) : "",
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
      setError("Enter a service name.");
      return;
    }
    if (!(Number(price) >= 0) || price.trim() === "") {
      setError("Enter a valid price.");
      return;
    }
    if (!(Number(duration) > 0)) {
      setError("Enter a duration of at least one minute.");
      return;
    }
    const categoryInputs = [womenPrice, menPrice, childPrice];
    if (categoryInputs.some((value) => value.trim() !== "" && !(Number(value) >= 0))) {
      setError("Enter valid category prices (0 or more).");
      return;
    }
    const categoryPrices: ServiceCategoryPrices = {};
    if (womenPrice.trim() !== "") categoryPrices.women = Number(womenPrice);
    if (menPrice.trim() !== "") categoryPrices.men = Number(menPrice);
    if (childPrice.trim() !== "") categoryPrices.child = Number(childPrice);
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        price: Number(price),
        duration: Math.round(Number(duration)),
        description: description.trim(),
        active,
        imageFile: imageFile ?? undefined,
        removeImage: !imageFile && existingImageRemoved,
        categoryPrices,
      });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="as-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form ref={dialogRef} className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-title" onSubmit={onSubmit}>
        <header className="as-header">
          <span className="as-header-icon" aria-hidden="true"><Scissors /></span>
          <div className="as-heading">
            <h1 id="as-title">{initial ? "Edit Service" : "Add New Service"}</h1>
            <p>
              {initial
                ? "Update this service's details, price and photo."
                : "Create a salon service with its price and duration."}
            </p>
          </div>
          <button type="button" className="as-close" aria-label="Close" onClick={onClose}><X aria-hidden="true" /></button>
        </header>

        <div className="as-body">
          <div className="as-grid">
            <label className="as-field as-wide">
              <span>Service Name <em>*</em></span>
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Hair Cut" maxLength={120} required />
            </label>
            <label className="as-field">
              <span>Price (₹) <em>*</em></span>
              <input type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="0" required />
            </label>
            <label className="as-field">
              <span>Duration (minutes) <em>*</em></span>
              <input type="number" min="1" max="1440" step="1" value={duration} onChange={(event) => setDuration(event.target.value)} required />
            </label>
            <label className="as-field as-wide">
              <span>Description <span className="as-optional">(Optional)</span></span>
              <textarea maxLength={250} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Briefly describe this service…" />
              <small className="as-counter">{description.length}/250</small>
            </label>
          </div>

          <div className="as-cat-group">
            <span className="as-cat-label">
              Category Prices <span className="as-optional">(Optional — leave blank to use the base price)</span>
            </span>
            <div className="as-cat-row">
              <label className="as-field">
                <span>Women (₹)</span>
                <input type="number" min="0" step="0.01" value={womenPrice} onChange={(event) => setWomenPrice(event.target.value)} placeholder={String(price || 0)} />
              </label>
              <label className="as-field">
                <span>Men (₹)</span>
                <input type="number" min="0" step="0.01" value={menPrice} onChange={(event) => setMenPrice(event.target.value)} placeholder={String(price || 0)} />
              </label>
              <label className="as-field">
                <span>Child (₹)</span>
                <input type="number" min="0" step="0.01" value={childPrice} onChange={(event) => setChildPrice(event.target.value)} placeholder={String(price || 0)} />
              </label>
            </div>
          </div>

          <div className="as-photo-row">
            <span className="as-photo">
              {imagePreview
                ? <img src={imagePreview} alt="Service photo preview" />
                : <span className="as-photo-empty"><Scissors aria-hidden="true" /></span>}
            </span>
            <div className="as-photo-actions">
              <label className="as-photo-btn" title="Choose service photo">
                <Camera aria-hidden="true" /> {imageFile || (initial?.imageUrl && !existingImageRemoved) ? "Change Photo" : "Add Photo"}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onImageChange} aria-label="Choose service photo" />
              </label>
              {(imageFile || (initial?.imageUrl && !existingImageRemoved)) && (
                <button type="button" className="as-photo-remove" onClick={removeImage}>
                  <X aria-hidden="true" /> Remove
                </button>
              )}
              <small>Optional · JPEG, PNG or WebP · up to 5 MB</small>
            </div>
          </div>

          <div className="as-status-row">
            <button
              type="button"
              role="switch"
              aria-checked={active}
              aria-label="Service status"
              className={`as-switch ${active ? "on" : ""}`}
              onClick={() => setActive(!active)}
            ><span /></button>
            <strong>{active ? "Active (Visible to customers)" : "Inactive (Hidden from customers)"}</strong>
          </div>

          <p className="as-note"><Globe aria-hidden="true" /> This service is always available for online booking.</p>

          {error && <p className="as-error" role="alert">{error}</p>}
        </div>

        <footer className="as-footer">
          <button type="button" className="as-cancel" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="as-save" disabled={saving}>{saving ? "Saving…" : initial ? "Save Changes" : "Save Service"}</button>
        </footer>
      </form>
    </div>
  );
}

export default AddServiceModal;