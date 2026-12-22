"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Phone,
  Search,
  UserRound,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/auth-client";
import type { ApiService } from "@/store/servicesStore";
import type { ApiStaff } from "@/lib/staff";
import "../../styles/appointment-form.css";

export interface AppointmentRecord {
  id: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  customerType: "women" | "men" | "child";
  status: string;
  totalPrice: number;
  notes: string | null;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  staffId: string | null;
  staffName: string | null;
  resourceId: string | null;
  resourceName: string | null;
  services: Array<{ serviceId: string | null; name: string; price: number; quantity: number }>;
}

export interface ResourceOption {
  id: string;
  name: string;
  kind: string;
}

const STEPS = ["Basic Details", "Staff & Resource", "Services", "Summary"] as const;
const CUSTOMER_TYPES: Array<{ value: "women" | "men" | "child"; label: string }> = [
  { value: "women", label: "Women" },
  { value: "men", label: "Men" },
  { value: "child", label: "Child" },
];

/** Price of one service for the chosen customer type (category price, else base). */
function priceOf(service: ApiService, customerType: string): number {
  const category = service.categoryPrices?.[customerType as keyof typeof service.categoryPrices];
  return typeof category === "number" && category >= 0 ? category : service.price;
}

interface AppointmentFormProps {
  staff: ApiStaff[];
  services: ApiService[];
  resources: ResourceOption[];
  initial: AppointmentRecord | null;
  defaultDate: string;
  /** Pre-fill staff/time when opening from a calendar lane click. */
  prefill?: { staffId?: string; startTime?: string };
  /** Status for newly created appointments (edits keep their current status). */
  defaultStatus?: "confirmed" | "waiting";
  onClose: () => void;
  onSaved: () => void;
}

export function AppointmentForm({
  staff, services, resources, initial, defaultDate, prefill, defaultStatus, onClose, onSaved,
}: AppointmentFormProps) {
  const [step, setStep] = useState(0);
  const [phone, setPhone] = useState(initial?.customerPhone ?? "");
  const [name, setName] = useState(initial?.customerName ?? "");
  const [email, setEmail] = useState(initial?.customerEmail ?? "");
  const [gender, setGender] = useState("");
  const [dob, setDob] = useState("");
  const [customerType, setCustomerType] = useState<AppointmentRecord["customerType"]>(initial?.customerType ?? "women");
  const [date, setDate] = useState(initial?.date ?? defaultDate);
  const [startTime, setStartTime] = useState(initial?.startTime ?? prefill?.startTime ?? "10:00");
  const [duration, setDuration] = useState(String(initial?.durationMinutes ?? 30));
  const [staffId, setStaffId] = useState(initial?.staffId ?? prefill?.staffId ?? "");
  const [resourceId, setResourceId] = useState(initial?.resourceId ?? "");
  const [quantities, setQuantities] = useState<Record<string, number>>(() => {
    if (!initial?.services) return {};
    const map: Record<string, number> = {};
    for (const service of initial.services) {
      if (service.serviceId) map[service.serviceId] = service.quantity;
    }
    return map;
  });
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [lookup, setLookup] = useState<"idle" | "loading" | "found" | "new">(initial ? "found" : "idle");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLFormElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const phoneDigits = phone.replace(/\D/g, "");
  const phoneEntered = phoneDigits.length >= 4;

  // Focus + escape + scroll lock while the wizard is open.
  useEffect(() => {
    restoreRef.current = document.activeElement as HTMLElement | null;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLElement>("input")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); onClose(); }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
      restoreRef.current?.focus?.();
    };
  }, [onClose]);

  // Debounced customer lookup once a phone number is entered. No synchronous
  // setState here (the react-hooks rule forbids it); the hints are gated on
  // `phoneEntered` at render time instead.
  useEffect(() => {
    if (!phoneEntered) return;
    let active = true;
    const timer = setTimeout(async () => {
      setLookup("loading");
      try {
        const res = await apiFetch<{ customer: { name: string; email: string | null; gender: string | null; dob: string | null } | null }>(
          `/api/v1/appointments/customer?phone=${encodeURIComponent(phone)}`,
        );
        if (!active) return;
        if (res.customer) {
          setName(res.customer.name);
          setEmail(res.customer.email ?? "");
          setGender(res.customer.gender ?? "");
          setDob(res.customer.dob ?? "");
          setLookup("found");
        } else {
          setLookup("new");
        }
      } catch {
        if (active) setLookup("new");
      }
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [phone, phoneEntered]);

  const selectedServices = useMemo(
    () => services.filter((service) => (quantities[service.id] ?? 0) > 0),
    [services, quantities],
  );
  const total = useMemo(
    () => selectedServices.reduce((sum, service) => sum + priceOf(service, customerType) * (quantities[service.id] ?? 0), 0),
    [selectedServices, quantities, customerType],
  );

  function toggleService(service: ApiService) {
    setQuantities((prev) => {
      const next = { ...prev };
      if ((next[service.id] ?? 0) > 0) delete next[service.id];
      else next[service.id] = 1;
      return next;
    });
  }

  function setQuantity(serviceId: string, quantity: number) {
    setQuantities((prev) => ({ ...prev, [serviceId]: Math.max(0, quantity) }));
  }

  function validateStep(index: number): string | null {
    if (index === 0) {
      if (!phoneEntered) return "Enter the customer's phone number.";
      if (!name.trim()) return "Enter the customer's name.";
    }
    if (index === 1) {
      if (!date) return "Choose a date.";
      if (!startTime) return "Choose a start time.";
      if (!(Number(duration) >= 5)) return "Duration must be at least 5 minutes.";
    }
    if (index === 2 && selectedServices.length === 0) return "Select at least one service.";
    return null;
  }

  function goNext() {
    const problem = validateStep(step);
    if (problem) { setError(problem); return; }
    setError(null);
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  }

  function goBack() {
    setError(null);
    setStep((current) => Math.max(current - 1, 0));
  }

  async function save() {
    if (saving) return;
    for (let index = 0; index < STEPS.length - 1; index += 1) {
      const problem = validateStep(index);
      if (problem) { setError(problem); setStep(index); return; }
    }
    setSaving(true);
    setError(null);
    try {
      const body = JSON.stringify({
        phone, name: name.trim(), email: email.trim(), gender, dob, customerType,
        date, startTime, durationMinutes: Number(duration),
        staffId: staffId || null, resourceId: resourceId || null,
        services: selectedServices.map((service) => ({ serviceId: service.id, quantity: quantities[service.id] ?? 1 })),
        // Edits keep the appointment's current status; new entries use the
        // page's default (the waiting list creates "waiting" entries).
        status: initial?.status ?? defaultStatus ?? "confirmed",
        notes: notes.trim(),
      });
      if (initial) {
        await apiFetch(`/api/v1/appointments/${initial.id}`, { method: "PATCH", body });
      } else {
        await apiFetch("/api/v1/appointments", { method: "POST", body });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the appointment.");
    } finally {
      setSaving(false);
    }
  }

  const summaryRows: Array<{ label: string; value: string }> = [
    { label: "Customer", value: `${name || "—"}${phone ? ` · ${phone}` : ""}` },
    { label: "Type", value: customerType[0].toUpperCase() + customerType.slice(1) },
    { label: "Date & time", value: `${date} · ${startTime} · ${duration} min` },
    { label: "Staff", value: staff.find((member) => member.id === staffId)?.name ?? "Any" },
    { label: "Resource", value: resources.find((resource) => resource.id === resourceId)?.name ?? "None" },
  ];

  return (
    <div className="apf-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form ref={dialogRef} className="apf-dialog" role="dialog" aria-modal="true" aria-labelledby="apf-title" onSubmit={(event) => event.preventDefault()}>
        <header className="apf-head">
          <div>
            <h2 id="apf-title">{initial ? "Edit Appointment" : "New Appointment"}</h2>
            <p>Book a service in a few quick steps.</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose}><X aria-hidden="true" /></button>
        </header>

        <nav className="apf-steps" aria-label="Appointment steps">
          {STEPS.map((label, index) => (
            <button
              key={label}
              type="button"
              className={`apf-step ${step === index ? "active" : ""} ${step > index ? "done" : ""}`}
              aria-current={step === index ? "step" : undefined}
              onClick={() => { setError(null); setStep(index); }}
            >
              <span className="apf-step-num">{step > index ? <Check aria-hidden="true" /> : index + 1}</span>
              {label}
            </button>
          ))}
        </nav>

        <div className="apf-body">
          {step === 0 && (
            <div className="apf-section">
              <label className="apf-field apf-phone">
                <span><Phone aria-hidden="true" /> Phone number</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="+91 98765 43210"
                  autoComplete="tel"
                />
                {phoneEntered && lookup === "loading" && <small className="apf-hint"><Loader2 aria-hidden="true" /> Searching customers…</small>}
                {phoneEntered && lookup === "found" && <small className="apf-hint good"><UserRound aria-hidden="true" /> Existing customer found — details filled in, edit if needed.</small>}
                {phoneEntered && lookup === "new" && <small className="apf-hint">New customer — fill in the details below.</small>}
              </label>

              <div className="apf-grid">
                <label className="apf-field">
                  <span>Full name</span>
                  <input value={name} onChange={(event) => setName(event.target.value)} disabled={!phoneEntered} placeholder="Customer name" />
                </label>
                <label className="apf-field">
                  <span>Email</span>
                  <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} disabled={!phoneEntered} placeholder="name@example.com" />
                </label>
                <label className="apf-field">
                  <span>Gender</span>
                  <select value={gender} onChange={(event) => setGender(event.target.value)} disabled={!phoneEntered}>
                    <option value="">Select</option>
                    <option>Female</option>
                    <option>Male</option>
                    <option>Non-binary</option>
                    <option>Prefer not to say</option>
                  </select>
                </label>
                <label className="apf-field">
                  <span>Date of birth</span>
                  <input type="date" value={dob} onChange={(event) => setDob(event.target.value)} disabled={!phoneEntered} />
                </label>
              </div>

              <div className="apf-field">
                <span>Customer type</span>
                <div className="apf-types" role="radiogroup" aria-label="Customer type">
                  {CUSTOMER_TYPES.map((type) => (
                    <button
                      key={type.value}
                      type="button"
                      role="radio"
                      aria-checked={customerType === type.value}
                      className={`apf-type ${customerType === type.value ? "active" : ""}`}
                      onClick={() => setCustomerType(type.value)}
                    >
                      {type.label}
                    </button>
                  ))}
                </div>
                <small className="apf-hint">Prices adjust automatically for Women, Men or Child.</small>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="apf-section">
              <div className="apf-grid">
                <label className="apf-field">
                  <span>Date</span>
                  <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
                </label>
                <label className="apf-field">
                  <span>Start time</span>
                  <input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
                </label>
                <label className="apf-field">
                  <span>Duration (minutes)</span>
                  <input type="number" min="5" max="720" step="5" value={duration} onChange={(event) => setDuration(event.target.value)} />
                </label>
              </div>
              <div className="apf-grid">
                <label className="apf-field">
                  <span>Staff</span>
                  <select value={staffId} onChange={(event) => setStaffId(event.target.value)}>
                    <option value="">Any available staff</option>
                    {staff.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                  </select>
                </label>
                <label className="apf-field">
                  <span>Resource (chair / room)</span>
                  <select value={resourceId} onChange={(event) => setResourceId(event.target.value)}>
                    <option value="">No specific resource</option>
                    {resources.map((resource) => <option key={resource.id} value={resource.id}>{resource.name}</option>)}
                  </select>
                </label>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="apf-section">
              <p className="apf-note">Select the services. Prices shown for <b>{CUSTOMER_TYPES.find((type) => type.value === customerType)?.label}</b>.</p>
              <div className="apf-services">
                {services.length === 0 && <p className="apf-note">No services available yet.</p>}
                {services.map((service) => {
                  const selected = (quantities[service.id] ?? 0) > 0;
                  return (
                    <div key={service.id} className={`apf-service ${selected ? "selected" : ""}`}>
                      <label className="apf-service-main">
                        <input type="checkbox" checked={selected} onChange={() => toggleService(service)} />
                        <span>
                          <strong>{service.name}</strong>
                          <small>{service.durationMinutes} min · ₹{priceOf(service, customerType).toLocaleString("en-IN")}</small>
                        </span>
                      </label>
                      {selected && (
                        <div className="apf-qty">
                          <button type="button" aria-label={`Decrease ${service.name}`} onClick={() => setQuantity(service.id, (quantities[service.id] ?? 1) - 1)}>−</button>
                          <span>{quantities[service.id] ?? 1}</span>
                          <button type="button" aria-label={`Increase ${service.name}`} onClick={() => setQuantity(service.id, (quantities[service.id] ?? 0) + 1)}>+</button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="apf-total">
                <span>Estimated total</span>
                <strong>₹{total.toLocaleString("en-IN")}</strong>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="apf-section">
              <div className="apf-summary">
                {summaryRows.map((row) => (
                  <div key={row.label}><span>{row.label}</span><strong>{row.value}</strong></div>
                ))}
                <div className="apf-summary-services">
                  <span>Services</span>
                  <ul>
                    {selectedServices.map((service) => (
                      <li key={service.id}>
                        {service.name} × {quantities[service.id] ?? 1}
                        <b>₹{(priceOf(service, customerType) * (quantities[service.id] ?? 1)).toLocaleString("en-IN")}</b>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="apf-summary-total">
                  <span>Total price</span>
                  <strong>₹{total.toLocaleString("en-IN")}</strong>
                </div>
              </div>
              <label className="apf-field">
                <span>Notes (optional)</span>
                <textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Any special requests…" />
              </label>
            </div>
          )}

          {error && <p className="apf-error" role="alert">{error}</p>}
        </div>

        <footer className="apf-foot">
          <button type="button" onClick={step === 0 ? onClose : goBack}>
            <ChevronLeft aria-hidden="true" /> {step === 0 ? "Cancel" : "Back"}
          </button>
          {step < STEPS.length - 1 ? (
            <button type="button" className="apf-primary" onClick={goNext}>
              Next <ChevronRight aria-hidden="true" />
            </button>
          ) : (
            <button type="button" className="apf-primary" onClick={save} disabled={saving}>
              {saving ? <Loader2 aria-hidden="true" /> : <Search aria-hidden="true" />}
              {saving ? "Saving…" : initial ? "Save Changes" : "Book Appointment"}
            </button>
          )}
        </footer>
      </form>
    </div>
  );
}

export default AppointmentForm;