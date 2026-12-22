"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ImagePlus, Layers, Plus, Trash2, Upload, X } from "lucide-react";
import "../../styles/create-package-wizard.css";

const STEPS = [
  "Package Details",
  "Add Services",
  "Pricing & Validity",
] as const;

const CATEGORIES = [
  { value: "Hair", label: "Hair Care" },
  { value: "Skin", label: "Skin Care" },
  { value: "Nails", label: "Nails" },
  { value: "Grooming", label: "Grooming" },
  { value: "Bridal", label: "Bridal" },
];

/** A catalog service offered for selection inside the package form. */
export interface PackageServiceOption {
  id: string;
  name: string;
  price: number;
  durationMinutes: number;
}

export interface PackageItemValues {
  serviceId: string;
  sessions: number;
}

export interface PackageWizardValues {
  name: string;
  packageCode: string;
  description: string;
  category: string;
  price: number;
  validityMonths: number;
  items: PackageItemValues[];
  /** Selected photo file — uploaded to the API (stored in Cloudflare R2). */
  imageFile?: File;
  /** Edit mode: true when the existing photo was removed (no new file). */
  removeImage?: boolean;
}

/** Prefill values for editing an existing package. */
export interface PackageWizardRecord {
  name: string;
  packageCode: string;
  description: string;
  category: string;
  price: number;
  validityMonths: number;
  /** Current photo URL (R2), if any — shown as the initial preview. */
  imageUrl?: string | null;
  items: PackageItemValues[];
}

interface WizardRow extends PackageItemValues {
  key: number;
}

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

let rowKey = 0;

export default function CreatePackageWizard({
  services,
  record,
  initialCode,
  onClose,
  onSave,
}: {
  /** The salon's active services the package can include. */
  services: PackageServiceOption[];
  record: PackageWizardRecord | null;
  initialCode: string;
  onClose: () => void;
  onSave: (values: PackageWizardValues, status: "active" | "draft") => void | Promise<void>;
}) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState(record?.name ?? "");
  const [code, setCode] = useState(record?.packageCode ?? initialCode);
  const [category, setCategory] = useState(record?.category ?? "Hair");
  const [description, setDescription] = useState(record?.description ?? "");
  const [rows, setRows] = useState<WizardRow[]>(() =>
    (record?.items ?? []).map((item) => ({ ...item, key: (rowKey += 1) })),
  );
  const [packagePrice, setPackagePrice] = useState(record?.price ? String(record.price) : "");
  const [validity, setValidity] = useState(String(record?.validityMonths ?? 3));
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  // Edit mode: the existing photo was removed and no new file was chosen.
  const [existingImageRemoved, setExistingImageRemoved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);

  const dialogRef = useRef<HTMLElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      restoreFocusRef.current?.focus?.();
    };
  }, [onClose]);

  const optionById = useMemo(
    () => new Map(services.map((service) => [service.id, service])),
    [services],
  );

  // Live numbers: regular price = Σ catalog price × sessions.
  const regularPrice = useMemo(
    () =>
      rows.reduce((total, row) => {
        const service = optionById.get(row.serviceId);
        return total + (service?.price ?? 0) * row.sessions;
      }, 0),
    [rows, optionById],
  );
  const salePrice = Number(packagePrice) || 0;
  const savings = Math.max(0, regularPrice - salePrice);
  const discount = regularPrice > 0 ? Math.round((savings / regularPrice) * 100) : 0;
  const chosenServices = rows.filter((row) => optionById.has(row.serviceId));

  useEffect(() => {
    if (!imagePreview?.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  function canAdvance(fromStep: number): boolean {
    if (fromStep === 1 && (!name.trim() || !code.trim())) {
      setError("Enter a package name and code to continue.");
      return false;
    }
    if (fromStep === 2 && chosenServices.length === 0) {
      setError("Add at least one service to this package.");
      return false;
    }
    if (
      fromStep === 3 &&
      (!Number.isFinite(salePrice) || salePrice <= 0 || salePrice > regularPrice ||
        !(Number(validity) >= 1 && Number(validity) <= 99))
    ) {
      setError("Enter a package price up to the regular price and a valid validity (1–99 months).");
      return false;
    }
    setError(null);
    return true;
  }

  function goToStep(nextStep: number) {
    if (nextStep > step) {
      for (let current = step; current < nextStep; current += 1) {
        if (!canAdvance(current)) return;
      }
    }
    setError(null);
    setStep(nextStep);
  }

  function addService() {
    setRows((current) => [...current, { key: (rowKey += 1), serviceId: "", sessions: 1 }]);
  }

  function updateRow(key: number, patch: Partial<PackageItemValues>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }

  async function save(status: "active" | "draft") {
    if (saving) return;
    if (!name.trim() || !code.trim()) {
      setError("Enter a package name and code before saving.");
      setStep(1);
      return;
    }
    if (status === "active" && (!canAdvance(1) || !canAdvance(2) || !canAdvance(3))) {
      setStep(
        chosenServices.length === 0 ? 2
          : salePrice <= 0 || salePrice > regularPrice || !(Number(validity) >= 1) ? 3
            : 1,
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          name: name.trim(),
          packageCode: code.trim(),
          description: description.trim(),
          category,
          price: salePrice,
          validityMonths: Math.max(1, Number(validity) || 1),
          items: chosenServices.map((row) => ({ serviceId: row.serviceId, sessions: row.sessions })),
          imageFile: imageFile ?? undefined,
          removeImage: !imageFile && existingImageRemoved,
        },
        status,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the package.");
    } finally {
      setSaving(false);
    }
  }

  function chooseImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError("Choose a JPG, PNG or WebP image up to 5 MB.");
      event.target.value = "";
      return;
    }
    setError(null);
    setImageFile(file);
    setExistingImageRemoved(false);
    // Blob URL is only a local preview; the file itself is what gets uploaded.
    setImagePreview(URL.createObjectURL(file));
  }

  function removeImage() {
    setImageFile(null);
    setImagePreview(null);
    if (imageInput.current) imageInput.current.value = "";
    // Editing with an existing photo: flag it so the API clears it.
    if (record?.imageUrl) setExistingImageRemoved(true);
  }

  const existingPhoto = Boolean(record?.imageUrl) && !existingImageRemoved;

  return (
    <div className="pk-backdrop cw-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section ref={dialogRef} className="cw-modal" role="dialog" aria-modal="true" aria-labelledby="cw-title">
        <header className="cw-head">
          <span className="cw-head-icon"><Layers aria-hidden="true" /></span>
          <div className="cw-head-copy">
            <h2 id="cw-title">{record ? "Edit Package" : "Create Package"}</h2>
            <p>Bundle existing salon services into a single package with a special price.</p>
          </div>
          <button type="button" className="cw-close" aria-label="Close package creator" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </header>

        <nav className="cw-steps" aria-label="Package creation steps">
          {STEPS.map((label, index) => {
            const stepNumber = index + 1;
            return (
              <button
                type="button"
                key={label}
                className={`cw-step${step === stepNumber ? " active" : ""}${step > stepNumber ? " complete" : ""}`}
                aria-current={step === stepNumber ? "step" : undefined}
                onClick={() => goToStep(stepNumber)}
              >
                <span className="cw-step-number">
                  {step > stepNumber ? <Check aria-hidden="true" /> : stepNumber}
                </span>
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="cw-content">
          {step === 1 && (
            <section className="cw-section" aria-labelledby="cw-details-title">
              <h3 id="cw-details-title">Package Details</h3>
              <div className="cw-details-grid">
                <label className="cw-field cw-full">
                  <span>Package Name <b>*</b></span>
                  <input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Bridal Glow Package" />
                </label>
                <label className="cw-field">
                  <span>Package Code <b>*</b></span>
                  <input required maxLength={24} value={code} onChange={(event) => setCode(event.target.value)} placeholder="PKG-001" />
                </label>
                <label className="cw-field">
                  <span>Category <b>*</b></span>
                  <select value={category} onChange={(event) => setCategory(event.target.value)}>
                    {CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  </select>
                </label>
                <label className="cw-field cw-full">
                  <span>Description</span>
                  <textarea maxLength={250} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Briefly describe this package…" />
                  <small>{description.length}/250</small>
                </label>
                <div className="cw-field cw-full">
                  <span>Package Image</span>
                  <div className="cw-image-control">
                    <div className="cw-image-preview">
                      {imagePreview ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={imagePreview} alt="Package preview" />
                      ) : existingPhoto ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={record?.imageUrl ?? ""} alt="Current package photo" />
                      ) : (
                        <ImagePlus aria-hidden="true" />
                      )}
                    </div>
                    <div className="cw-image-buttons">
                      <button type="button" className="cw-upload" onClick={() => imageInput.current?.click()}>
                        <Upload aria-hidden="true" />
                        <span>{imageFile || existingPhoto ? "Change Image" : "Upload Image"}<small>JPG, PNG or WebP (Max 5 MB)</small></span>
                      </button>
                      {(imageFile || existingPhoto) && (
                        <button type="button" className="cw-image-remove" onClick={removeImage}>
                          <X aria-hidden="true" /> Remove
                        </button>
                      )}
                    </div>
                    <input
                      ref={imageInput}
                      className="cw-file-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={chooseImage}
                      aria-label="Upload package image"
                    />
                  </div>
                </div>
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="cw-section" aria-labelledby="cw-services-title">
              <div className="cw-section-heading">
                <div>
                  <h3 id="cw-services-title">Add Services to Package</h3>
                  <p>Pick from your salon&apos;s existing services and set the sessions included.</p>
                </div>
                <button type="button" className="cw-add-service" onClick={addService}>
                  <Plus aria-hidden="true" /> Add Service
                </button>
              </div>
              <div className="cw-service-table">
                <div className="cw-service-row cw-service-heading">
                  <span>Service</span><span>Sessions</span><span>Unit Price (₹)</span><span>Total (₹)</span><span>Actions</span>
                </div>
                {rows.map((row) => {
                  const service = optionById.get(row.serviceId);
                  const unitPrice = service?.price ?? 0;
                  return (
                    <div className="cw-service-row" key={row.key}>
                      <label className="cw-service-name">
                        <span className="sr-only">Service</span>
                        <select
                          value={row.serviceId}
                          onChange={(event) => updateRow(row.key, { serviceId: event.target.value })}
                        >
                          <option value="">Select service</option>
                          {services.map((option) => {
                            const takenByAnotherRow = rows.some(
                              (other) => other.key !== row.key && other.serviceId === option.id,
                            );
                            return (
                              <option
                                key={option.id}
                                value={option.id}
                                disabled={takenByAnotherRow}
                              >
                                {option.name}
                              </option>
                            );
                          })}
                        </select>
                      </label>
                      <label>
                        <span className="sr-only">Sessions</span>
                        <input
                          type="number"
                          min="1"
                          max="99"
                          value={row.sessions}
                          aria-label={`Sessions for ${service?.name || "service"}`}
                          onChange={(event) => updateRow(row.key, { sessions: Math.min(99, Math.max(1, Number(event.target.value) || 1)) })}
                        />
                      </label>
                      <span>{service ? money(unitPrice) : "—"}</span>
                      <b>{service ? money(unitPrice * row.sessions) : "—"}</b>
                      <button
                        type="button"
                        aria-label={`Remove ${service?.name || "service"}`}
                        onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}
                      >
                        <Trash2 aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
                {rows.length === 0 && (
                  <div className="cw-service-empty">
                    <p>
                      {services.length === 0
                        ? "No services available yet — add services in Services & Pricing first."
                        : "No services added yet."}
                    </p>
                    {services.length > 0 && (
                      <button type="button" className="cw-add-service" onClick={addService}>
                        <Plus aria-hidden="true" /> Add your first service
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="cw-regular-price">
                <span>Regular price</span>
                <strong>{money(regularPrice)}</strong>
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="cw-section" aria-labelledby="cw-pricing-title">
              <h3 id="cw-pricing-title">Pricing &amp; Validity</h3>
              <div className="cw-price-summary">
                {chosenServices.map((row) => {
                  const service = optionById.get(row.serviceId)!;
                  return (
                    <div key={row.key}>
                      <span>{service.name} × {row.sessions}</span>
                      <b>{money(service.price * row.sessions)}</b>
                    </div>
                  );
                })}
                <div className="cw-price-total">
                  <strong>Regular price · {money(regularPrice)}</strong>
                </div>
              </div>
              <div className="cw-pricing-fields">
                <label className="cw-field">
                  <span>Package price (₹) <b>*</b></span>
                  <input
                    required
                    type="number"
                    min="1"
                    max={regularPrice || undefined}
                    value={packagePrice}
                    onChange={(event) => setPackagePrice(event.target.value)}
                  />
                </label>
                <label className="cw-field">
                  <span>Validity in months <b>*</b></span>
                  <input
                    required
                    type="number"
                    min="1"
                    max="99"
                    value={validity}
                    onChange={(event) => setValidity(event.target.value)}
                  />
                </label>
              </div>
              <div className="cw-savings">
                <span>Customer savings</span>
                <strong>{money(savings)}{discount > 0 ? ` (${discount}% off)` : ""}</strong>
              </div>
            </section>
          )}

          {error && <p className="cw-error" role="alert">{error}</p>}
        </div>

        <footer className="cw-footer">
          <button type="button" className="cw-cancel" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="cw-draft" onClick={() => save("draft")} disabled={saving}>Save as Draft</button>
          {step < STEPS.length ? (
            <button type="button" className="cw-next" onClick={() => goToStep(step + 1)}>
              Next: {STEPS[step]}
            </button>
          ) : (
            <button type="button" className="cw-next" onClick={() => save("active")} disabled={saving}>
              {saving ? "Saving…" : record ? "Save Changes" : "Create Package"}
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}