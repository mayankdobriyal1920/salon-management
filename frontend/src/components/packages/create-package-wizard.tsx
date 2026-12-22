"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ImagePlus, Layers, Plus, Trash2, Upload, X } from "lucide-react";
import Image from "next/image";
import "../../styles/create-package-wizard.css";

const STEPS = [
  "Package Details",
  "Add Services",
  "Pricing & Validity",
  "Additional Settings",
] as const;

const CATEGORIES = [
  { value: "Hair", label: "Hair Care" },
  { value: "Skin", label: "Skin Care" },
  { value: "Nails", label: "Nails" },
  { value: "Grooming", label: "Grooming" },
  { value: "Bridal", label: "Bridal" },
];

const SERVICES = [
  { name: "Haircut", price: 499 },
  { name: "Hair Spa", price: 1499 },
  { name: "Styling", price: 499 },
  { name: "Beard Styling", price: 699 },
  { name: "Cleanup", price: 799 },
  { name: "Facial", price: 1999 },
  { name: "Manicure", price: 799 },
  { name: "Pedicure", price: 899 },
];

type PackageType = "service" | "product" | "combo";

interface PackageService {
  id: number;
  name: string;
  sessions: number;
}

export interface PackageWizardRecord {
  id: number;
  name: string;
  description: string;
  category: string;
  price: number;
  originalPrice: number;
  validityMonths: number;
  servicesCount: number;
  packageCode?: string;
  status: "Active" | "Draft" | "Inactive";
}

export interface PackageWizardValues {
  kind: "package";
  name: string;
  description: string;
  category: string;
  originalPrice: number;
  price: number;
  validityMonths: number;
  servicesCount: number;
  packageCode: string;
}

function money(value: number): string {
  return `₹${value.toLocaleString("en-IN")}`;
}

function initialServices(record: PackageWizardRecord | null): PackageService[] {
  if (!record || record.servicesCount < 1) return [];
  return SERVICES.slice(0, Math.min(record.servicesCount, SERVICES.length)).map((service, index) => ({
    id: index + 1,
    name: service.name,
    sessions: 1,
  }));
}

export default function CreatePackageWizard({
  record,
  initialCode,
  onClose,
  onSave,
}: {
  record: PackageWizardRecord | null;
  initialCode: string;
  onClose: () => void;
  onSave: (values: PackageWizardValues, status: "Active" | "Draft") => void;
}) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState(record?.name ?? "");
  const [code, setCode] = useState(record?.packageCode ?? initialCode);
  const [category, setCategory] = useState(record?.category ?? "Hair");
  const [description, setDescription] = useState(record?.description ?? "");
  const [packageType, setPackageType] = useState<PackageType>("service");
  const [services, setServices] = useState<PackageService[]>(() => initialServices(record));
  const initialRegularPrice = initialServices(record).reduce((total, item) => {
    const service = SERVICES.find((entry) => entry.name === item.name);
    return total + (service?.price ?? 0) * item.sessions;
  }, 0);
  const [packagePrice, setPackagePrice] = useState(
    record?.price ? String(Math.min(record.price, Math.max(1, initialRegularPrice))) : "",
  );
  const [validity, setValidity] = useState(String(record?.validityMonths ?? 3));
  const [visibility, setVisibility] = useState("salon-and-online");
  const [usageRule, setUsageRule] = useState("purchaser");
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const serviceId = useRef(record?.servicesCount ?? 0);
  const imageInput = useRef<HTMLInputElement>(null);

  const regularPrice = useMemo(
    () =>
      services.reduce((total, item) => {
        const service = SERVICES.find((entry) => entry.name === item.name);
        return total + (service?.price ?? 0) * item.sessions;
      }, 0),
    [services],
  );
  const salePrice = Number(packagePrice) || 0;
  const savings = Math.max(0, regularPrice - salePrice);
  const discount = regularPrice > 0 ? Math.round((savings / regularPrice) * 100) : 0;

  useEffect(() => {
    if (!imagePreview?.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  function canAdvance(fromStep: number): boolean {
    if (fromStep === 1 && (!name.trim() || !code.trim())) {
      setError("Enter a package name and code to continue.");
      return false;
    }
    if (fromStep === 2 && !services.some((service) => service.name)) {
      setError("Add at least one service to this package.");
      return false;
    }
    if (
      fromStep === 3 &&
      (!Number.isFinite(salePrice) || salePrice <= 0 || salePrice > regularPrice || Number(validity) < 1)
    ) {
      setError("Enter a package price up to the regular price and a valid duration.");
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
    serviceId.current += 1;
    setServices((current) => [...current, { id: serviceId.current, name: "", sessions: 1 }]);
  }

  function updateService(id: number, patch: Partial<PackageService>) {
    setServices((current) =>
      current.map((service) => (service.id === id ? { ...service, ...patch } : service)),
    );
  }

  function save(status: "Active" | "Draft") {
    if (!name.trim() || !code.trim()) {
      setError("Enter a package name and code before saving.");
      setStep(1);
      return;
    }
    if (status === "Active" && (!canAdvance(1) || !canAdvance(2) || !canAdvance(3))) {
      setStep(
        !name.trim() || !code.trim()
          ? 1
          : !services.some((service) => service.name)
            ? 2
            : 3,
      );
      return;
    }
    onSave(
      {
        kind: "package",
        name: name.trim(),
        description: description.trim(),
        category,
        originalPrice: regularPrice,
        price: salePrice,
        validityMonths: Math.max(1, Number(validity) || 1),
        servicesCount: services.length,
        packageCode: code.trim(),
      },
      status,
    );
  }

  function chooseImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setError("Choose a JPG or PNG image up to 2 MB.");
      event.target.value = "";
      return;
    }
    setError(null);
    setImagePreview(URL.createObjectURL(file));
  }

  return (
    <div className="pk-backdrop cw-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="cw-modal" role="dialog" aria-modal="true" aria-labelledby="cw-title">
        <header className="cw-head">
          <span className="cw-head-icon"><Layers aria-hidden="true" /></span>
          <div className="cw-head-copy">
            <h2 id="cw-title">{record ? "Edit Package" : "Create Package"}</h2>
            <p>Bundle multiple services into a single package with a special price.</p>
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
                  <input required maxLength={85} value={name} onChange={(event) => setName(event.target.value)} />
                </label>
                <label className="cw-field">
                  <span>Package Code <b>*</b></span>
                  <input required maxLength={24} value={code} onChange={(event) => setCode(event.target.value)} />
                </label>
                <label className="cw-field">
                  <span>Category <b>*</b></span>
                  <select value={category} onChange={(event) => setCategory(event.target.value)}>
                    {CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  </select>
                </label>
                <label className="cw-field cw-full">
                  <span>Description</span>
                  <textarea maxLength={200} value={description} onChange={(event) => setDescription(event.target.value)} />
                  <small>{description.length}/200</small>
                </label>
                <div className="cw-field cw-full">
                  <span>Package Image</span>
                  <div className="cw-image-control">
                    <div className="cw-image-preview">
                      {imagePreview ? (
                        <Image src={imagePreview} alt="Package preview" width={160} height={160} unoptimized />
                      ) : (
                        <ImagePlus aria-hidden="true" />
                      )}
                    </div>
                    <button type="button" className="cw-upload" onClick={() => imageInput.current?.click()}>
                      <Upload aria-hidden="true" />
                      <span>Upload Image<small>JPG, PNG (Max 2 MB)</small></span>
                    </button>
                    <input
                      ref={imageInput}
                      className="cw-file-input"
                      type="file"
                      accept="image/jpeg,image/png"
                      onChange={chooseImage}
                      aria-label="Upload package image"
                    />
                  </div>
                </div>
              </div>

              <fieldset className="cw-package-type">
                <legend>Package Type</legend>
                {([
                  ["service", "Service Package", "Bundle multiple salon services"],
                  ["product", "Product Package", "Bundle salon products"],
                  ["combo", "Combo Package", "Services + Products"],
                ] as const).map(([value, title, subtitle]) => (
                  <label key={value} className={packageType === value ? "selected" : ""}>
                    <input
                      type="radio"
                      name="package-type"
                      value={value}
                      checked={packageType === value}
                      onChange={() => setPackageType(value)}
                    />
                    <span><b>{title}</b><small>{subtitle}</small></span>
                  </label>
                ))}
              </fieldset>
            </section>
          )}

          {step === 2 && (
            <section className="cw-section" aria-labelledby="cw-services-title">
              <div className="cw-section-heading">
                <div>
                  <h3 id="cw-services-title">Add Services to Package</h3>
                  <p>Select the services and number of sessions included.</p>
                </div>
                <button type="button" className="cw-add-service" onClick={addService}>
                  <Plus aria-hidden="true" /> Add Service
                </button>
              </div>
              <div className="cw-service-table">
                <div className="cw-service-row cw-service-heading">
                  <span>Service</span><span>Sessions</span><span>Unit Price (₹)</span><span>Total (₹)</span><span>Actions</span>
                </div>
                {services.map((item) => {
                  const unitPrice = SERVICES.find((service) => service.name === item.name)?.price ?? 0;
                  return (
                    <div className="cw-service-row" key={item.id}>
                      <label className="cw-service-name">
                        <span className="sr-only">Service</span>
                        <select
                          value={item.name}
                          onChange={(event) => updateService(item.id, { name: event.target.value })}
                        >
                          <option value="">Select service</option>
                          {SERVICES.map((service) => (
                            <option key={service.name} value={service.name}>{service.name}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span className="sr-only">Sessions</span>
                        <input
                          type="number"
                          min="1"
                          max="99"
                          value={item.sessions}
                          aria-label={`Quantity for ${item.name || "service"}`}
                          onChange={(event) => updateService(item.id, { sessions: Math.max(1, Number(event.target.value) || 1) })}
                        />
                      </label>
                      <span>{money(unitPrice)}</span>
                      <b>{money(unitPrice * item.sessions)}</b>
                      <button
                        type="button"
                        aria-label={`Remove ${item.name || "service"}`}
                        onClick={() => setServices((current) => current.filter((service) => service.id !== item.id))}
                      >
                        <Trash2 aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
                {services.length === 0 && (
                  <div className="cw-service-empty">
                    <p>No services added yet.</p>
                    <button type="button" className="cw-add-service" onClick={addService}>
                      <Plus aria-hidden="true" /> Add your first service
                    </button>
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
                {services.map((item) => {
                  const unitPrice = SERVICES.find((service) => service.name === item.name)?.price ?? 0;
                  return (
                    <div key={item.id}>
                      <span>{item.name || "Service"} × {item.sessions}</span>
                      <b>{money(unitPrice * item.sessions)}</b>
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
                <strong>{money(savings)} ({discount}% off)</strong>
              </div>
            </section>
          )}

          {step === 4 && (
            <section className="cw-section" aria-labelledby="cw-settings-title">
              <h3 id="cw-settings-title">Additional Settings</h3>
              <div className="cw-settings-fields">
                <label className="cw-field">
                  <span>Visibility</span>
                  <select value={visibility} onChange={(event) => setVisibility(event.target.value)}>
                    <option value="salon-and-online">In salon and online</option>
                    <option value="salon">In salon only</option>
                    <option value="online">Online only</option>
                  </select>
                </label>
                <label className="cw-field">
                  <span>Usage rules</span>
                  <select value={usageRule} onChange={(event) => setUsageRule(event.target.value)}>
                    <option value="purchaser">Purchaser only</option>
                    <option value="shared">Can be shared</option>
                  </select>
                </label>
              </div>
              <div className="cw-final-summary">
                <span className="cw-final-icon"><Layers aria-hidden="true" /></span>
                <div>
                  <strong>{name || "New package"}</strong>
                  <span>{money(salePrice)} · {validity} month(s) · {services.length} item(s)</span>
                </div>
              </div>
            </section>
          )}

          {error && <p className="cw-error" role="alert">{error}</p>}
        </div>

        <footer className="cw-footer">
          <button type="button" className="cw-cancel" onClick={onClose}>Cancel</button>
          <button type="button" className="cw-draft" onClick={() => save("Draft")}>Save as Draft</button>
          {step < STEPS.length ? (
            <button type="button" className="cw-next" onClick={() => goToStep(step + 1)}>
              Next: {STEPS[step]}
            </button>
          ) : (
            <button type="button" className="cw-next" onClick={() => save("Active")}>
              {record ? "Save Changes" : "Create Package"}
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
