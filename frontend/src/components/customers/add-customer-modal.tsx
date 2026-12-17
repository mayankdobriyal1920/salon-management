"use client";
/* eslint-disable @next/next/no-img-element -- photo preview is a local file/data URL */

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  Crown,
  FileText,
  Info,
  LockKeyhole,
  MapPin,
  Pencil,
  SlidersHorizontal,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import "../../styles/add-customer-modal.css";

export type CustomerModalMode = "new" | "edit";

export type CustomerGender = "Male" | "Female" | "Other";
export type CustomerStatusValue = "Active" | "Inactive" | "VIP" | "New";

/** Everything the CRM page needs in order to create or update a customer. */
export interface CustomerFormValues {
  name: string;
  phone: string;
  alternatePhone: string;
  email: string;
  anniversary: string;
  dateOfBirth: string;
  gender: CustomerGender;
  status: CustomerStatusValue;
  address: string;
  unit: string;
  city: string;
  state: string;
  pincode: string;
  preferredContact: string;
  preferredStaff: string;
  preferredService: string;
  preferences: string;
  membershipPlan: string;
  membershipExpiry: string;
  loyaltyPoints: number;
  notes: string;
  avatar?: string;
}

export interface AddCustomerModalProps {
  mode: CustomerModalMode;
  customerId?: string;
  initial?: Partial<CustomerFormValues>;
  onClose: () => void;
  onSave: (values: CustomerFormValues) => void;
}

const TABS: Array<{ label: string; icon: LucideIcon }> = [
  { label: "Basic Details", icon: UserRound },
  { label: "Address & Contact", icon: MapPin },
  { label: "Preferences", icon: SlidersHorizontal },
  { label: "Membership", icon: Crown },
  { label: "Notes", icon: FileText },
];

const COUNTRIES = [
  { code: "+91", flag: "🇮🇳" },
  { code: "+65", flag: "🇸🇬" },
  { code: "+1", flag: "🇺🇸" },
  { code: "+44", flag: "🇬🇧" },
];

const STATUSES: CustomerStatusValue[] = ["Active", "Inactive", "VIP", "New"];
const MEMBERSHIPS = ["None", "Silver Member", "Gold Member", "Platinum Member"];
const CONTACT_MODES = ["Phone", "WhatsApp", "Email"];

function splitPhone(phone: string | undefined): { code: string; number: string } {
  if (!phone) return { code: "+91", number: "" };
  const match = phone.match(/^(\+\d+)\s*(.*)$/);
  return match
    ? { code: match[1], number: match[2] }
    : { code: "+91", number: phone };
}

function shortDate(iso: string): string {
  if (!iso) return "Pick date";
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "Pick date";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function ageFrom(dob: string): string {
  if (!dob) return "—";
  const birth = new Date(`${dob}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return "—";
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age--;
  return `${Math.max(0, age)} years`;
}

export function AddCustomerModal({
  mode,
  customerId,
  initial,
  onClose,
  onSave,
}: AddCustomerModalProps) {
  const mobile = splitPhone(initial?.phone);
  const alternate = splitPhone(initial?.alternatePhone);

  const [tab, setTab] = useState(0);
  const [fullName, setFullName] = useState(initial?.name ?? "");
  const [mobileCode, setMobileCode] = useState(mobile.code);
  const [mobileNumber, setMobileNumber] = useState(mobile.number);
  const [alternateCode, setAlternateCode] = useState(alternate.code);
  const [alternateNumber, setAlternateNumber] = useState(alternate.number);
  const [email, setEmail] = useState(initial?.email ?? "");
  const [anniversary, setAnniversary] = useState(initial?.anniversary ?? "");
  const [dob, setDob] = useState(initial?.dateOfBirth ?? "");
  const [gender, setGender] = useState<CustomerGender>(initial?.gender ?? "Female");
  const [status, setStatus] = useState<CustomerStatusValue>(initial?.status ?? "Active");
  const [photo, setPhoto] = useState<string | undefined>(initial?.avatar);
  const [address, setAddress] = useState(initial?.address ?? "");
  const [unit, setUnit] = useState(initial?.unit ?? "");
  const [city, setCity] = useState(initial?.city ?? "");
  const [state, setState] = useState(initial?.state ?? "Maharashtra");
  const [pincode, setPincode] = useState(initial?.pincode ?? "");
  const [preferredContact, setPreferredContact] = useState(initial?.preferredContact ?? "Phone");
  const [stylist, setStylist] = useState(initial?.preferredStaff ?? "");
  const [service, setService] = useState(initial?.preferredService ?? "");
  const [preferences, setPreferences] = useState(initial?.preferences ?? "");
  const [membership, setMembership] = useState(initial?.membershipPlan ?? "None");
  const [expiry, setExpiry] = useState(initial?.membershipExpiry ?? "");
  const [points, setPoints] = useState(String(initial?.loyaltyPoints ?? 0));
  const [notes, setNotes] = useState(initial?.notes ?? "");

  const dialogRef = useRef<HTMLFormElement>(null);
  const anniversaryRef = useRef<HTMLInputElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTarget = dialogRef.current?.querySelector<HTMLElement>(
      "input:not([readonly]):not([type=hidden]), select, textarea"
    );
    focusTarget?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) return;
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

  function onPhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPhoto(String(reader.result));
    reader.readAsDataURL(file);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave({
      name: fullName.trim(),
      phone: `${mobileCode} ${mobileNumber.trim()}`.trim(),
      alternatePhone: alternateNumber.trim()
        ? `${alternateCode} ${alternateNumber.trim()}`
        : "",
      email: email.trim(),
      anniversary,
      dateOfBirth: dob,
      gender,
      status,
      address: address.trim(),
      unit: unit.trim(),
      city: city.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
      preferredContact,
      preferredStaff: stylist.trim(),
      preferredService: service.trim(),
      preferences: preferences.trim(),
      membershipPlan: membership,
      membershipExpiry: expiry,
      loyaltyPoints: Math.max(0, Number(points) || 0),
      notes: notes.trim(),
      avatar: photo,
    });
  }

  const title = mode === "edit" ? "Edit Customer" : "Add New Customer";
  const subtitle =
    mode === "edit"
      ? "Update the customer's contact, personal and membership details."
      : "Create a new customer profile with contact, personal and membership details.";

  return (
    <div
      className="acm-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        ref={dialogRef}
        className="acm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="acm-title"
        aria-describedby="acm-subtitle"
        onSubmit={onSubmit}
      >
        <header className="acm-header">
          <span className="acm-header-icon" aria-hidden="true">
            <UserRound />
          </span>
          <div className="acm-heading">
            <h1 id="acm-title">{title}</h1>
            <p id="acm-subtitle">{subtitle}</p>
          </div>
          <button
            type="button"
            className="acm-close"
            aria-label="Close"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </button>
        </header>

        <div className="acm-body">
          <nav className="acm-tabs" aria-label="Customer details">
            {TABS.map(({ label, icon: Icon }, index) => (
              <button
                key={label}
                type="button"
                className={tab === index ? "active" : ""}
                aria-pressed={tab === index}
                onClick={() => setTab(index)}
              >
                <Icon aria-hidden="true" />
                {label}
              </button>
            ))}
          </nav>

          <div className="acm-content">
            <h2 className="acm-section-title">{TABS[tab].label}</h2>

            {tab === 0 && (
              <section className="acm-section" aria-label="Basic Details">
                <div className="acm-basic-layout">
                  <div className="acm-grid">
                    <label className="acm-field">
                      <span>Full Name <em>*</em></span>
                      <input
                        name="fullName"
                        value={fullName}
                        onChange={(event) => setFullName(event.target.value)}
                        required
                        autoComplete="name"
                        placeholder="e.g. Riya Sharma"
                      />
                    </label>

                    <label className="acm-field">
                      <span>
                        Customer ID
                        <span className="acm-hint" title="Automatically assigned" aria-label="Automatically assigned">
                          <Info aria-hidden="true" />
                        </span>
                      </span>
                      <span className="acm-control acm-locked">
                        <input name="customerId" value={customerId ?? "CUS—"} readOnly />
                        <LockKeyhole className="acm-lock" aria-hidden="true" />
                      </span>
                    </label>

                    <label className="acm-field">
                      <span>Mobile Number <em>*</em></span>
                      <span className="acm-control">
                        <span className="acm-flag" aria-hidden="true">
                          {COUNTRIES.find((country) => country.code === mobileCode)?.flag}
                        </span>
                        <select
                          aria-label="Mobile country code"
                          value={mobileCode}
                          onChange={(event) => setMobileCode(event.target.value)}
                        >
                          {COUNTRIES.map((country) => (
                            <option key={country.code}>{country.code}</option>
                          ))}
                        </select>
                        <input
                          type="tel"
                          name="mobile"
                          value={mobileNumber}
                          onChange={(event) => setMobileNumber(event.target.value)}
                          required
                          placeholder="98765 43210"
                        />
                      </span>
                    </label>

                    <label className="acm-field">
                      <span>Alternate Number</span>
                      <span className="acm-control">
                        <span className="acm-flag" aria-hidden="true">
                          {COUNTRIES.find((country) => country.code === alternateCode)?.flag}
                        </span>
                        <select
                          aria-label="Alternate country code"
                          value={alternateCode}
                          onChange={(event) => setAlternateCode(event.target.value)}
                        >
                          {COUNTRIES.map((country) => (
                            <option key={country.code}>{country.code}</option>
                          ))}
                        </select>
                        <input
                          type="tel"
                          name="alternate"
                          value={alternateNumber}
                          onChange={(event) => setAlternateNumber(event.target.value)}
                          placeholder="98234 56789"
                        />
                      </span>
                    </label>

                    <label className="acm-field">
                      <span>Email Address</span>
                      <input
                        type="email"
                        name="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="name@email.com"
                      />
                    </label>

                    <div className="acm-field">
                      <span className="acm-field-label">Anniversary</span>
                      <span className="acm-control">
                        <input
                          ref={anniversaryRef}
                          type="date"
                          name="anniversary"
                          value={anniversary}
                          onChange={(event) => setAnniversary(event.target.value)}
                          className="acm-date-hidden"
                          tabIndex={-1}
                          aria-hidden="true"
                        />
                        <button
                          type="button"
                          className="acm-date-button"
                          onClick={() => anniversaryRef.current?.showPicker?.() ?? anniversaryRef.current?.focus()}
                          aria-label="Pick anniversary"
                        >
                          {shortDate(anniversary)}
                        </button>
                        <Info className="acm-control-icon" aria-hidden="true" />
                      </span>
                    </div>

                    <label className="acm-field">
                      <span>Date of Birth</span>
                      <span className="acm-control acm-date">
                        <input
                          type="date"
                          name="dob"
                          value={dob}
                          lang="en-GB"
                          onChange={(event) => setDob(event.target.value)}
                        />
                      </span>
                    </label>

                    <div className="acm-field">
                      <span className="acm-field-label">Age (Auto)</span>
                      <output className="acm-age">{ageFrom(dob)}</output>
                    </div>

                    <fieldset className="acm-field acm-gender">
                      <legend>Gender</legend>
                      <div>
                        {(["Female", "Male", "Other"] as CustomerGender[]).map((option) => (
                          <label key={option} className="acm-radio">
                            <input
                              type="radio"
                              name="gender"
                              value={option}
                              checked={gender === option}
                              onChange={() => setGender(option)}
                            />
                            {option}
                          </label>
                        ))}
                      </div>
                    </fieldset>

                    <label className="acm-field">
                      <span>Status <em>*</em></span>
                      <span className="acm-control">
                        <span className={`acm-status-dot ${status.toLowerCase()}`} aria-hidden="true" />
                        <select value={status} onChange={(event) => setStatus(event.target.value as CustomerStatusValue)}>
                          {STATUSES.map((option) => <option key={option}>{option}</option>)}
                        </select>
                      </span>
                    </label>
                  </div>

                  <div className="acm-photo">
                    {photo ? (
                      <img src={photo} alt="Customer portrait" className="acm-portrait" />
                    ) : (
                      <span className="acm-portrait acm-portrait-empty" aria-hidden="true">
                        <UserRound />
                      </span>
                    )}
                    <label className="acm-photo-edit" title="Upload photo">
                      <Pencil aria-hidden="true" />
                      <input
                        type="file"
                        accept="image/jpeg,image/png"
                        onChange={onPhotoChange}
                        aria-label="Upload photo"
                      />
                    </label>
                    <div className="acm-photo-label">Upload Photo</div>
                    <small>JPG, PNG (Max 5 MB)</small>
                  </div>
                </div>
              </section>
            )}

            {tab === 1 && (
              <section className="acm-section" aria-label="Address & Contact">
                <div className="acm-grid">
                  <label className="acm-field">
                    <span>Street Address</span>
                    <input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="123 MG Road" />
                  </label>
                  <label className="acm-field">
                    <span>Apartment / Building</span>
                    <input value={unit} onChange={(event) => setUnit(event.target.value)} placeholder="Flat 4B" />
                  </label>
                  <label className="acm-field">
                    <span>City</span>
                    <input value={city} onChange={(event) => setCity(event.target.value)} placeholder="Pune" />
                  </label>
                  <label className="acm-field">
                    <span>State</span>
                    <input value={state} onChange={(event) => setState(event.target.value)} />
                  </label>
                  <label className="acm-field">
                    <span>Postal Code</span>
                    <input value={pincode} onChange={(event) => setPincode(event.target.value)} placeholder="411001" />
                  </label>
                  <label className="acm-field">
                    <span>Preferred Contact</span>
                    <select value={preferredContact} onChange={(event) => setPreferredContact(event.target.value)}>
                      {CONTACT_MODES.map((option) => <option key={option}>{option}</option>)}
                    </select>
                  </label>
                </div>
              </section>
            )}

            {tab === 2 && (
              <section className="acm-section" aria-label="Preferences">
                <div className="acm-grid">
                  <label className="acm-field">
                    <span>Preferred Stylist</span>
                    <input value={stylist} onChange={(event) => setStylist(event.target.value)} placeholder="e.g. Neha" />
                  </label>
                  <label className="acm-field">
                    <span>Preferred Service</span>
                    <input value={service} onChange={(event) => setService(event.target.value)} placeholder="e.g. Hair Colour" />
                  </label>
                </div>
                <label className="acm-field acm-stack">
                  <span>Product preferences and allergies</span>
                  <textarea rows={4} value={preferences} onChange={(event) => setPreferences(event.target.value)} placeholder="e.g. Ammonia-free colour only" />
                </label>
              </section>
            )}

            {tab === 3 && (
              <section className="acm-section" aria-label="Membership">
                <div className="acm-grid">
                  <label className="acm-field">
                    <span>Membership Plan</span>
                    <select value={membership} onChange={(event) => setMembership(event.target.value)}>
                      {MEMBERSHIPS.map((option) => <option key={option}>{option}</option>)}
                    </select>
                  </label>
                  <label className="acm-field">
                    <span>Expiry Date</span>
                    <span className="acm-control acm-date">
                      <input type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} />
                    </span>
                  </label>
                  <label className="acm-field">
                    <span>Loyalty Points</span>
                    <input type="number" min="0" value={points} onChange={(event) => setPoints(event.target.value)} />
                  </label>
                </div>
              </section>
            )}

            {tab === 4 && (
              <section className="acm-section" aria-label="Notes">
                <label className="acm-field acm-stack">
                  <span>Customer Notes</span>
                  <textarea rows={8} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Add a note…" />
                </label>
              </section>
            )}
          </div>
        </div>

        <footer className="acm-footer">
          <button type="button" className="acm-cancel" onClick={onClose}>Cancel</button>
          <button type="submit" className="acm-save">Save Customer</button>
        </footer>
      </form>
    </div>
  );
}

export default AddCustomerModal;
