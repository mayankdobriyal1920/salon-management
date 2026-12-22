"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  BadgePercent,
  CalendarDays,
  Check,
  Gift,
  ImagePlus,
  Settings2,
  ShoppingBag,
  Tag,
  UsersRound,
  X,
} from "lucide-react";
import Image from "next/image";
import { ApiRequestError } from "@/lib/auth-client";
import type {
  OfferAudience,
  OfferBenefitType,
  OfferDetails,
  OfferFormValues,
  OfferType,
} from "./offer-types";
import "../../styles/create-offer-modal.css";

/** Human-readable message from an API failure (field errors first). */
function errorText(err: unknown): string {
  if (err instanceof ApiRequestError && err.body && typeof err.body === "object") {
    const fieldErrors = (err.body as { fieldErrors?: Record<string, string> }).fieldErrors;
    const first = fieldErrors && Object.values(fieldErrors)[0];
    if (first) return first;
  }
  return err instanceof Error && err.message
    ? err.message
    : "Could not save the offer. Please try again.";
}

const OFFER_TYPES: OfferType[] = [
  "Discount",
  "Combo",
  "Seasonal",
  "Festive",
  "New Customer",
  "Loyalty",
];

const SERVICE_CATEGORIES = ["Hair", "Skin", "Nails", "Grooming", "Bridal"];

const FORM_SECTIONS = [
  { title: "Offer Details", description: "Basic information", icon: Tag },
  { title: "Offer Benefits", description: "Discount, pricing & rules", icon: BadgePercent },
  { title: "Validity & Targeting", description: "Duration & customers", icon: UsersRound },
  { title: "Display Settings", description: "Visibility & promotion", icon: Settings2 },
] as const;

const BENEFITS: Array<{
  value: OfferBenefitType;
  title: string;
  description: string;
}> = [
  { value: "percentage", title: "Percentage Discount", description: "Reduce the service price by a percentage" },
  { value: "flat", title: "Flat Discount", description: "Take a fixed amount off the price" },
  { value: "combo", title: "Combo Offer", description: "Bundle services for one special price" },
  { value: "buy-get", title: "Buy & Get", description: "Reward a purchase with a free service" },
];

const DEFAULT_DETAILS: Omit<OfferDetails, "code"> = {
  type: "Discount",
  benefitType: "percentage",
  benefitValue: 25,
  applyToAllServices: true,
  redemptionLimit: null,
  perCustomerLimit: 1,
  audience: "all",
  showOnlineBooking: true,
  showPosBilling: true,
  scheduleForLater: false,
};

export interface OfferFormRecord {
  id: number;
  name: string;
  description: string;
  category: string;
  offerStartDate?: string;
  offerEndDate?: string;
  offerValue?: string;
  offerDetails?: OfferDetails;
  /** Existing R2 photo (edit mode) — shown as the initial preview. */
  imageUrl?: string | null;
}

function offerValueLabel(benefit: OfferBenefitType, value: number): string {
  const formatted = value.toLocaleString("en-IN");
  if (benefit === "percentage") return `${value}% OFF`;
  if (benefit === "flat") return `₹${formatted} OFF`;
  if (benefit === "combo") return `₹${formatted} Combo`;
  return `Buy ${value}, Get 1 Free`;
}

function dateOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <label className="co-switch-row">
      <span className="co-switch-copy">
        <strong>{label}</strong>
        {description && <small>{description}</small>}
      </span>
      <input
        className="co-switch-input"
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="co-switch-track" aria-hidden="true"><span /></span>
    </label>
  );
}

function FormSection({
  title,
  description,
  icon,
  children,
  sectionRef,
}: {
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
  sectionRef: (element: HTMLElement | null) => void;
}) {
  return (
    <section className="co-section" ref={sectionRef}>
      <div className="co-section-heading">
        <span className="co-section-icon">{icon}</span>
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export default function CreateOfferModal({
  record,
  initialCode,
  duplicate = false,
  onClose,
  onSave,
}: {
  record: OfferFormRecord | null;
  initialCode: string;
  /** Duplicate flow: pre-filled from an existing offer but saved as a new one. */
  duplicate?: boolean;
  onClose: () => void;
  /** Persists the offer (create or update); throws on API failure. */
  onSave: (values: OfferFormValues, status: "Active" | "Draft") => Promise<void> | void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sectionRefs = useRef<Array<HTMLElement | null>>([]);
  const [activeSection, setActiveSection] = useState(0);
  const [name, setName] = useState(record?.name ?? "");
  const [code, setCode] = useState(record?.offerDetails?.code ?? initialCode);
  const [offerType, setOfferType] = useState<OfferType>(
    record?.offerDetails?.type ?? (OFFER_TYPES.includes(record?.category as OfferType) ? record?.category as OfferType : "Discount"),
  );
  const [category, setCategory] = useState(
    record?.offerDetails?.serviceCategory ??
      (SERVICE_CATEGORIES.includes(record?.category ?? "") ? record?.category ?? "Hair" : "Hair"),
  );
  const [shortDescription, setShortDescription] = useState(record?.description ?? "");
  const [benefitType, setBenefitType] = useState<OfferBenefitType>(
    record?.offerDetails?.benefitType ?? DEFAULT_DETAILS.benefitType,
  );
  const [benefitValue, setBenefitValue] = useState(
    record?.offerDetails?.benefitValue ?? DEFAULT_DETAILS.benefitValue,
  );
  const [applyToAllServices, setApplyToAllServices] = useState(
    record?.offerDetails?.applyToAllServices ?? DEFAULT_DETAILS.applyToAllServices,
  );
  const [offerStartDate, setOfferStartDate] = useState(record?.offerStartDate ?? dateOffset(0));
  const [offerEndDate, setOfferEndDate] = useState(record?.offerEndDate ?? dateOffset(30));
  const [redemptionLimit, setRedemptionLimit] = useState(
    record?.offerDetails?.redemptionLimit?.toString() ?? "unlimited",
  );
  const [perCustomerLimit, setPerCustomerLimit] = useState(
    record?.offerDetails?.perCustomerLimit ?? DEFAULT_DETAILS.perCustomerLimit,
  );
  const [audience, setAudience] = useState<OfferAudience>(
    record?.offerDetails?.audience ?? DEFAULT_DETAILS.audience,
  );
  const [showOnlineBooking, setShowOnlineBooking] = useState(
    record?.offerDetails?.showOnlineBooking ?? DEFAULT_DETAILS.showOnlineBooking,
  );
  const [showPosBilling, setShowPosBilling] = useState(
    record?.offerDetails?.showPosBilling ?? DEFAULT_DETAILS.showPosBilling,
  );
  const [scheduleForLater, setScheduleForLater] = useState(
    record?.offerDetails?.scheduleForLater ?? DEFAULT_DETAILS.scheduleForLater,
  );
  const [imageFile, setImageFile] = useState<File | null>(null);
  // Preview: data URL for a freshly picked file, R2 URL when editing.
  const [imagePreview, setImagePreview] = useState<string | undefined>(
    record?.imageUrl ?? undefined,
  );
  // Edit mode: the existing photo was removed and no new file was chosen.
  const [imageRemoved, setImageRemoved] = useState(false);
  const [imageError, setImageError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function navigateToSection(index: number) {
    setActiveSection(index);
    sectionRefs.current[index]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleImageChange(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setImageError("Choose an image file.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setImageError("Choose an image smaller than 2 MB.");
      return;
    }
    setImageError("");
    setImageFile(file);
    setImageRemoved(false);
    // Data URL is only a local preview; the file itself is what gets uploaded.
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setImagePreview(reader.result);
    };
    reader.onerror = () => setImageError("The selected image could not be read.");
    reader.readAsDataURL(file);
  }

  function removeImage() {
    setImageFile(null);
    setImagePreview(undefined);
    // Editing with an existing photo: flag it so the API clears it.
    if (record?.imageUrl) setImageRemoved(true);
  }

  async function save(status: "Active" | "Draft") {
    if (saving) return;
    if (!formRef.current?.reportValidity()) return;
    if (offerStartDate > offerEndDate) {
      setError("Choose an end date on or after the start date.");
      navigateToSection(2);
      return;
    }
    if (benefitValue <= 0) {
      setError("Enter a benefit value greater than zero.");
      navigateToSection(1);
      return;
    }
    setError("");
    setSaving(true);
    try {
      const offerDetails: OfferDetails = {
        code: code.trim().toUpperCase(),
        type: offerType,
        serviceCategory: category,
        benefitType,
        benefitValue,
        applyToAllServices,
        redemptionLimit: redemptionLimit === "unlimited" ? null : Number(redemptionLimit),
        perCustomerLimit,
        audience,
        showOnlineBooking,
        showPosBilling,
        scheduleForLater,
      };
      await onSave({
        kind: "offer",
        name: name.trim(),
        description: shortDescription.trim(),
        category,
        offerStartDate,
        offerEndDate,
        offerValue: offerValueLabel(benefitType, benefitValue),
        offerDetails,
        imageFile: imageFile ?? undefined,
        removeImage: !imageFile && imageRemoved,
      }, status);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save("Active");
  }

  return (
    <div className="co-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form
        ref={formRef}
        className="co-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="co-title"
        onSubmit={submit}
      >
        <header className="co-header">
          <span className="co-header-icon"><Tag aria-hidden="true" /></span>
          <div className="co-header-copy">
            <h2 id="co-title">{record && !duplicate ? "Edit Offer" : "Create New Offer"}</h2>
            <p>Create a compelling offer to attract customers and boost your salon&apos;s revenue</p>
          </div>
          <button type="button" className="co-close" aria-label="Close offer form" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </header>

        <nav className="co-sidebar" aria-label="Offer form sections">
          <ol>
            {FORM_SECTIONS.map(({ title, description, icon: Icon }, index) => (
              <li key={title}>
                <button
                  type="button"
                  className={activeSection === index ? "active" : ""}
                  aria-current={activeSection === index ? "step" : undefined}
                  onClick={() => navigateToSection(index)}
                >
                  <span className="co-step-number">{index < activeSection ? <Check aria-hidden="true" /> : index + 1}</span>
                  <span className="co-step-copy">
                    <strong>{title}</strong>
                    <small>{description}</small>
                  </span>
                  <Icon className="co-step-icon" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
          <div className="co-sidebar-promo">
            <Gift aria-hidden="true" />
            <strong>Great offers bring customers back</strong>
            <span>Make yours stand out with clear benefits and thoughtful targeting.</span>
          </div>
        </nav>

        <main className="co-content">
          <FormSection
            title="Offer Details"
            description="Basic information about your offer"
            icon={<Tag aria-hidden="true" />}
            sectionRef={(element) => { sectionRefs.current[0] = element; }}
          >
            <div className="co-field-grid">
              <label className="co-field">
                <span>Offer Name <b>*</b></span>
                <input required maxLength={85} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g., Summer Glow Special" />
              </label>
              <label className="co-field">
                <span>Offer Code <b>*</b></span>
                <input
                  required
                  pattern="OFR-[0-9]{4}"
                  title="Use the format OFR-1001"
                  maxLength={8}
                  value={code}
                  onChange={(event) => setCode(event.target.value.toUpperCase())}
                  placeholder="OFR-1008"
                />
              </label>
              <label className="co-field">
                <span>Offer Type <b>*</b></span>
                <select required value={offerType} onChange={(event) => setOfferType(event.target.value as OfferType)}>
                  {OFFER_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
              </label>
              <label className="co-field">
                <span>Service Category <b>*</b></span>
                <select required value={category} onChange={(event) => setCategory(event.target.value)}>
                  {SERVICE_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
            </div>

            <div className="co-field co-image-field">
              <span>Offer Image <small>(Optional)</small></span>
              <div className="co-image-upload">
                {imagePreview ? (
                  <Image src={imagePreview} alt="Offer preview" width={320} height={220} unoptimized />
                ) : (
                  <span className="co-image-placeholder"><ImagePlus aria-hidden="true" /></span>
                )}
                <div className="co-image-actions">
                  <strong>{imagePreview ? "Offer image selected" : "Add an image to promote this offer"}</strong>
                  <small>JPG, PNG or WebP · up to 2 MB</small>
                  <div>
                    <button type="button" className="co-secondary-button" onClick={() => fileInputRef.current?.click()} disabled={saving}>
                      <ImagePlus aria-hidden="true" /> {imagePreview ? "Change image" : "Upload image"}
                    </button>
                    {imagePreview && (
                      <button type="button" className="co-text-button" onClick={removeImage} disabled={saving}>Remove</button>
                    )}
                  </div>
                </div>
                <input
                  ref={fileInputRef}
                  className="co-file-input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(event) => {
                    handleImageChange(event.target.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                />
              </div>
              {imageError && <small className="co-field-error" role="alert">{imageError}</small>}
            </div>

            <label className="co-field">
              <span>Short Description <small>(Optional)</small></span>
              <textarea
                maxLength={200}
                rows={3}
                value={shortDescription}
                onChange={(event) => setShortDescription(event.target.value)}
                placeholder="Briefly describe what makes this offer special"
              />
              <small className="co-character-count">{shortDescription.length}/200 characters</small>
            </label>
          </FormSection>

          <FormSection
            title="Offer Benefits"
            description="Choose the value customers will receive"
            icon={<BadgePercent aria-hidden="true" />}
            sectionRef={(element) => { sectionRefs.current[1] = element; }}
          >
            <fieldset className="co-benefit-choice">
              <legend>Benefit Type <b>*</b></legend>
              <div className="co-benefit-grid">
                {BENEFITS.map((benefit) => (
                  <label key={benefit.value} className={benefitType === benefit.value ? "selected" : ""}>
                    <input
                      type="radio"
                      name="benefitType"
                      value={benefit.value}
                      checked={benefitType === benefit.value}
                      onChange={() => setBenefitType(benefit.value)}
                    />
                    <span className="co-radio-indicator" />
                    <span>
                      <strong>{benefit.title}</strong>
                      <small>{benefit.description}</small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="co-field-grid co-benefit-controls">
              <label className="co-field">
                <span>{benefitType === "percentage" ? "Discount Percentage" : benefitType === "flat" ? "Discount Amount" : benefitType === "combo" ? "Combo Price" : "Buy Quantity"} <b>*</b></span>
                <div className="co-input-suffix">
                  <input
                    required
                    type="number"
                    min="1"
                    max={benefitType === "percentage" ? 100 : undefined}
                    step="1"
                    value={benefitValue}
                    onChange={(event) => setBenefitValue(Number(event.target.value))}
                  />
                  <span>{benefitType === "percentage" ? "%" : benefitType === "buy-get" ? "services" : "₹"}</span>
                </div>
              </label>
              <div className="co-benefit-preview">
                <span>Offer preview</span>
                <strong>{offerValueLabel(benefitType, benefitValue || 0)}</strong>
              </div>
            </div>

            <Switch
              checked={applyToAllServices}
              onChange={setApplyToAllServices}
              label="Apply to All Services in Category"
              description="This offer will be available for every service in the selected category."
            />
          </FormSection>

          <FormSection
            title="Validity & Targeting"
            description="Set when the offer runs and who can use it"
            icon={<CalendarDays aria-hidden="true" />}
            sectionRef={(element) => { sectionRefs.current[2] = element; }}
          >
            <div className="co-field-grid">
              <label className="co-field">
                <span>Valid From <b>*</b></span>
                <input required type="date" value={offerStartDate} onChange={(event) => setOfferStartDate(event.target.value)} />
              </label>
              <label className="co-field">
                <span>Valid Through <b>*</b></span>
                <input required type="date" value={offerEndDate} onChange={(event) => setOfferEndDate(event.target.value)} />
              </label>
              <label className="co-field">
                <span>Total Redemption Limit</span>
                <select value={redemptionLimit} onChange={(event) => setRedemptionLimit(event.target.value)}>
                  <option value="unlimited">No limit</option>
                  {[10, 25, 50, 100, 250, 500].map((limit) => <option key={limit} value={limit}>{limit} redemptions</option>)}
                </select>
              </label>
              <label className="co-field">
                <span>Limit Per Customer</span>
                <input
                  type="number"
                  min="1"
                  max="99"
                  step="1"
                  value={perCustomerLimit}
                  onChange={(event) => setPerCustomerLimit(Number(event.target.value))}
                />
              </label>
            </div>

            <fieldset className="co-audience-choice">
              <legend>Customer Eligibility</legend>
              <div>
                {([
                  ["all", "All Customers", "Available to everyone"],
                  ["new", "New Customers", "First-time customers only"],
                  ["existing", "Existing Customers", "Returning customers only"],
                ] as const).map(([value, title, description]) => (
                  <label key={value} className={audience === value ? "selected" : ""}>
                    <input
                      type="radio"
                      name="audience"
                      value={value}
                      checked={audience === value}
                      onChange={() => setAudience(value)}
                    />
                    <span className="co-radio-indicator" />
                    <span><strong>{title}</strong><small>{description}</small></span>
                  </label>
                ))}
              </div>
            </fieldset>
          </FormSection>

          <FormSection
            title="Display Settings"
            description="Choose where customers can discover and use this offer"
            icon={<Settings2 aria-hidden="true" />}
            sectionRef={(element) => { sectionRefs.current[3] = element; }}
          >
            <div className="co-display-options">
              <Switch
                checked={showOnlineBooking}
                onChange={setShowOnlineBooking}
                label="Show on Online Booking"
                description="Customers can see and apply this offer while booking online."
              />
              <span className="co-display-icon"><CalendarDays aria-hidden="true" /></span>
            </div>
            <div className="co-display-options">
              <Switch
                checked={showPosBilling}
                onChange={setShowPosBilling}
                label="Show on POS / Billing"
                description="Make this offer available to staff at checkout."
              />
              <span className="co-display-icon"><ShoppingBag aria-hidden="true" /></span>
            </div>
            <div className="co-display-options">
              <Switch
                checked={scheduleForLater}
                onChange={setScheduleForLater}
                label="Schedule for Later"
                description="Keep the offer hidden until its start date."
              />
              <span className="co-display-icon"><CalendarDays aria-hidden="true" /></span>
            </div>
          </FormSection>
          {error && <p className="co-error" role="alert">{error}</p>}
        </main>

        <footer className="co-footer">
          <span className="co-footer-note"><Gift aria-hidden="true" /> Offers are saved to your salon workspace.</span>
          <div className="co-footer-actions">
            <button type="button" className="co-secondary-button" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="button" className="co-secondary-button" onClick={() => void save("Draft")} disabled={saving}>Save as Draft</button>
            <button type="submit" className="co-primary-button" disabled={saving}>{saving ? "Saving…" : record && !duplicate ? "Save Changes" : "Create Offer"}</button>
          </div>
        </footer>
      </form>
    </div>
  );
}
