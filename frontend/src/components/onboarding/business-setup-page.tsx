"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  Armchair,
  Bath,
  Clock,
  DoorOpen,
  FileText,
  Info,
  Rocket,
  Settings2,
  Tag,
  Users,
} from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { ApiRequestError, apiFetch } from "@/lib/auth-client";
import "../../styles/business-setup.css";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const CURRENCIES = ["INR (₹)", "USD ($)", "SGD ($)", "EUR (€)"] as const;

type FormErrors = Record<string, string>;

export function BusinessSetupPage() {
  const router = useRouter();
  useSearchParams();

  const [days, setDays] = useState<Set<string>>(() => new Set());
  const [opening, setOpening] = useState("");
  const [closing, setClosing] = useState("");
  const [totalStaff, setTotalStaff] = useState("");
  const [chairs, setChairs] = useState("");
  const [washStations, setWashStations] = useState("");
  const [rooms, setRooms] = useState("");
  const [currency, setCurrency] = useState("");
  const [prefix, setPrefix] = useState("");
  const [gst, setGst] = useState(false);
  const [inventory, setInventory] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function toggleDay(day: string) {
    setDays((current) => {
      const next = new Set(current);
      if (next.has(day)) next.delete(day);
      else next.add(day);
      return next;
    });
    setErrors((current) => ({ ...current, workingDays: "" }));
  }

  function clearError(key: string) {
    setErrors((current) => ({ ...current, [key]: "" }));
    setError("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setStatus("");
    const next: FormErrors = {};
    if (days.size === 0) next.workingDays = "Select at least one working day.";
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(opening)) next.opening = "Select an opening time.";
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(closing)) next.closing = "Select a closing time.";
    if (!next.opening && !next.closing && closing <= opening) next.closing = "Closing time must be after opening time.";

    const staffNum = Number(totalStaff);
    const chairsNum = Number(chairs);
    const washNum = washStations === "" ? 0 : Number(washStations);
    const roomsNum = rooms === "" ? 0 : Number(rooms);

    if (!Number.isInteger(staffNum) || staffNum < 1) next.totalStaff = "Enter total staff (at least 1).";
    if (!Number.isInteger(chairsNum) || chairsNum < 1) next.serviceChairs = "Enter service chairs (at least 1).";
    if (!Number.isInteger(washNum) || washNum < 0) next.washStations = "Enter a valid number.";
    if (!Number.isInteger(roomsNum) || roomsNum < 0) next.serviceRooms = "Enter a valid number.";
    if (!CURRENCIES.includes(currency as (typeof CURRENCIES)[number])) next.currency = "Select a currency.";
    if (!/^[A-Z0-9]{1,10}$/.test(prefix.trim().toUpperCase())) next.invoicePrefix = "Prefix must be 1–10 letters or digits.";

    setErrors(next);
    if (Object.keys(next).length > 0) {
      setError("Please fix the highlighted fields.");
      return;
    }

    void (async () => {
      try {
        setSubmitting(true);
        setStatus("Saving business setup…");
        await apiFetch("/api/v1/onboarding/business-setup", {
          method: "POST",
          body: JSON.stringify({
            workingDays: [...days],
            opening,
            closing,
            totalStaff: staffNum,
            serviceChairs: chairsNum,
            washStations: washNum,
            serviceRooms: roomsNum,
            services: [],
            currency,
            invoicePrefix: prefix.trim(),
            gstBilling: gst,
            inventoryTracking: inventory,
          }),
        });
        router.push("/onboarding/success");
      } catch (cause) {
        if (cause instanceof ApiRequestError && cause.status === 401) {
          router.push("/login");
          return;
        }
        setError(cause instanceof Error ? cause.message : "Unable to save setup.");
      } finally {
        setSubmitting(false);
      }
    })();
  }

  return (
    <main className="bs-layout">
      <aside className="bs-side">
        <div className="bs-brand">
          <Logo className="bs-brand-icon" width={48} height={48} />
          Salon<span className="bs-purple">Desk</span>
        </div>
        <p className="bs-tagline">SALON BUSINESS OPERATING SYSTEM</p>
        <nav className="bs-steps" aria-label="Onboarding progress">
          <div className="bs-step active">
            <div className="bs-circle">✓</div>
            Salon Details
          </div>
          <div className="bs-step active">
            <div className="bs-circle">2</div>
            <strong>Business Setup</strong>
          </div>
          <div className="bs-step">
            <div className="bs-circle">3</div>
            Get Started
          </div>
        </nav>
        <h1>
          Configure your
          <br />
          salon business
        </h1>
        <p>Set up your working hours, staff, resources and basic preferences.</p>
        <div
          className="bs-photo"
          role="img"
          aria-label="Purple salon chair and illuminated mirror"
        />
        <div className="bs-almost">
          <span className="bs-purple">
            <Rocket className="bs-icon" aria-hidden="true" />
          </span>
          <div>
            <strong style={{ fontSize: 21 }}>Almost there!</strong>
            <p>Just a few more details to get your salon ready on SalonStudio.</p>
          </div>
        </div>
      </aside>

      <form className="bs-main" onSubmit={handleSubmit} noValidate>
        <header className="bs-header">
          <div className="bs-gear">
            <Settings2 className="bs-icon" aria-hidden="true" />
          </div>
          <div>
            <h2>Business Setup</h2>
            <p>Configure your salon operations and preferences.</p>
          </div>
        </header>

        <div className="bs-top">
          <section className="bs-panel">
            <div className="bs-section-title">
              <Users aria-hidden="true" />
              Working Hours
            </div>
            <div className="bs-label">
              Working Days <span className="bs-req">*</span>
            </div>
            <div className="bs-days">
              {DAYS.map((day) => {
                const on = days.has(day);
                return (
                  <button
                    key={day}
                    type="button"
                    className={`bs-day${on ? " on" : ""}`}
                    aria-pressed={on}
                    onClick={() => toggleDay(day)}
                  >
                    <span aria-hidden="true">{on ? "✓" : "☑"}</span> {day}
                  </button>
                );
              })}
            </div>
            {errors.workingDays && <p className="bs-error">{errors.workingDays}</p>}
            <div className="bs-label">
              Business Hours <span className="bs-req">*</span>
            </div>
            <div className="bs-hours">
              <div className="bs-control" style={errors.opening ? { borderColor: "#b91c1c" } : undefined}>
                <Clock className="bs-icon" aria-hidden="true" />
                <input
                  type="time"
                  value={opening}
                  onChange={(event) => { setOpening(event.target.value); clearError("opening"); }}
                  aria-label="Opening time"
                  required
                />
              </div>
              <b>to</b>
              <div className="bs-control" style={errors.closing ? { borderColor: "#b91c1c" } : undefined}>
                <Clock className="bs-icon" aria-hidden="true" />
                <input
                  type="time"
                  value={closing}
                  onChange={(event) => { setClosing(event.target.value); clearError("closing"); }}
                  aria-label="Closing time"
                  required
                />
              </div>
            </div>
            {errors.opening && <p className="bs-error">{errors.opening}</p>}
            {errors.closing && <p className="bs-error">{errors.closing}</p>}
          </section>

          <section className="bs-panel">
            <div className="bs-section-title">
              <Users aria-hidden="true" />
              Staff &amp; Resources
            </div>
            <div className="bs-fields">
              <div className="bs-field">
                <label htmlFor="bs-total-staff">
                  Total Staff <span className="bs-req">*</span>
                </label>
                <div className="bs-control" style={errors.totalStaff ? { borderColor: "#b91c1c" } : undefined}>
                  <Users className="bs-icon" aria-hidden="true" />
                  <input
                    id="bs-total-staff"
                    type="number"
                    min="1"
                    inputMode="numeric"
                    value={totalStaff}
                    onChange={(event) => { setTotalStaff(event.target.value); clearError("totalStaff"); }}
                    placeholder="e.g. 8"
                    required
                  />
                </div>
                {errors.totalStaff && <p className="bs-error">{errors.totalStaff}</p>}
              </div>
              <div className="bs-field">
                <label htmlFor="bs-chairs">
                  Service Chairs <span className="bs-req">*</span>
                </label>
                <div className="bs-control" style={errors.serviceChairs ? { borderColor: "#b91c1c" } : undefined}>
                  <Armchair className="bs-icon" aria-hidden="true" />
                  <input
                    id="bs-chairs"
                    type="number"
                    min="1"
                    inputMode="numeric"
                    value={chairs}
                    onChange={(event) => { setChairs(event.target.value); clearError("serviceChairs"); }}
                    placeholder="e.g. 4"
                    required
                  />
                </div>
                {errors.serviceChairs && <p className="bs-error">{errors.serviceChairs}</p>}
              </div>
              <div className="bs-field">
                <label htmlFor="bs-wash">Wash Stations</label>
                <div className="bs-control">
                  <Bath className="bs-icon" aria-hidden="true" />
                  <input
                    id="bs-wash"
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={washStations}
                    onChange={(event) => { setWashStations(event.target.value); clearError("washStations"); }}
                    placeholder="0"
                  />
                </div>
                {errors.washStations && <p className="bs-error">{errors.washStations}</p>}
              </div>
              <div className="bs-field">
                <label htmlFor="bs-rooms">
                  Service Rooms <span style={{ fontWeight: 400 }}>(Optional)</span>
                </label>
                <div className="bs-control">
                  <DoorOpen className="bs-icon" aria-hidden="true" />
                  <input
                    id="bs-rooms"
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={rooms}
                    onChange={(event) => { setRooms(event.target.value); clearError("serviceRooms"); }}
                    placeholder="0"
                  />
                </div>
                {errors.serviceRooms && <p className="bs-error">{errors.serviceRooms}</p>}
              </div>
            </div>
          </section>
        </div>

        <div className="bs-bottom">
          <section className="bs-panel" style={{ gridColumn: "1 / -1" }}>
            <div className="bs-section-title">
              <Tag aria-hidden="true" />
              Basic Preferences
            </div>
            <div className="bs-prefs">
              <div className="bs-fields">
                <div className="bs-field">
                  <label htmlFor="bs-currency">
                    Currency <span className="bs-req">*</span>
                  </label>
                  <div className="bs-control" style={errors.currency ? { borderColor: "#b91c1c" } : undefined}>
                    <span>₹</span>
                    <select
                      id="bs-currency"
                      value={currency}
                      onChange={(event) => { setCurrency(event.target.value); clearError("currency"); }}
                      required
                    >
                      <option value="">Select currency</option>
                      {CURRENCIES.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                  {errors.currency && <p className="bs-error">{errors.currency}</p>}
                </div>
                <div className="bs-field">
                  <label htmlFor="bs-prefix">
                    Invoice Number Prefix <span className="bs-req">*</span>
                  </label>
                  <div className="bs-control" style={errors.invoicePrefix ? { borderColor: "#b91c1c" } : undefined}>
                    <FileText className="bs-icon" aria-hidden="true" />
                    <input
                      id="bs-prefix"
                      value={prefix}
                      onChange={(event) => { setPrefix(event.target.value); clearError("invoicePrefix"); }}
                      placeholder="e.g. SD"
                      maxLength={10}
                      required
                    />
                  </div>
                  {errors.invoicePrefix && <p className="bs-error">{errors.invoicePrefix}</p>}
                </div>
              </div>
              <div className="bs-toggles">
                <label className="bs-toggle-row">
                  <input
                    className="bs-switch"
                    type="checkbox"
                    checked={gst}
                    onChange={(event) => setGst(event.target.checked)}
                  />
                  <span>
                    <strong>Enable GST Billing</strong>
                    <small>For registered businesses</small>
                  </span>
                </label>
                <label className="bs-toggle-row">
                  <input
                    className="bs-switch"
                    type="checkbox"
                    checked={inventory}
                    onChange={(event) => setInventory(event.target.checked)}
                  />
                  <span>
                    <strong>Enable Inventory Tracking</strong>
                    <small>Manage product stock and consumption</small>
                  </span>
                </label>
              </div>
            </div>
          </section>
        </div>

        {error && <p className="bs-error" role="alert">{error}</p>}
        {status && !error && <p className="bs-status" role="status">{status}</p>}

        <footer className="bs-footer">
          <div className="bs-note">
            <Info size={16} aria-hidden="true" />
            You can add services later from the Services section.
          </div>
          <button type="submit" className="bs-primary" disabled={submitting}>
            {submitting ? "Saving…" : "Finish Setup →"}
          </button>
        </footer>
      </form>
    </main>
  );
}
