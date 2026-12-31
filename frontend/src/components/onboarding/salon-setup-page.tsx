"use client";

import { useRouter } from "next/navigation";
import { useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import {
  Armchair,
  Building2,
  CalendarDays,
  Clock,
  FileText,
  Grid2x2,
  LocateFixed,
  Mail,
  MapPin,
  Phone,
  Scissors,
  Store,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { ApiRequestError, apiFetch } from "@/lib/auth-client";
import "../../styles/salon-setup.css";

function Field({
  label,
  icon: Icon,
  required,
  cols,
  error,
  children,
}: {
  label: string;
  icon: LucideIcon;
  required?: boolean;
  cols?: number;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label
      className="ss-field"
      style={cols ? ({ "--cols": cols } as CSSProperties) : undefined}
    >
      {label} {required && <b>*</b>}
      <span className="ss-control" style={error ? { borderColor: "#b91c1c" } : undefined}>
        <Icon aria-hidden="true" />
        {children}
      </span>
      {error && <span className="ss-error" style={{ display: "block", marginTop: 4 }}>{error}</span>}
    </label>
  );
}

type FormState = {
  salonName: string;
  salonType: string;
  category: string;
  gstType: string;
  country: string;
  state: string;
  city: string;
  address: string;
  pincode: string;
  phone: string;
  email: string;
  staff: string;
  chairs: string;
  workingDays: string;
  opening: string;
  closing: string;
};

const EMPTY_FORM: FormState = {
  salonName: "",
  salonType: "",
  category: "",
  gstType: "",
  country: "",
  state: "",
  city: "",
  address: "",
  pincode: "",
  phone: "",
  email: "",
  staff: "",
  chairs: "",
  workingDays: "",
  opening: "",
  closing: "",
};

type FormErrors = Partial<Record<keyof FormState, string>>;

const SALON_TYPES = ["Unisex Salon", "Men's Salon", "Women's Salon", "Spa"];
const CATEGORIES = ["Hair, Beauty & Grooming", "Hair", "Beauty", "Spa"];
const GST_TYPES = ["Registered (with GST)", "Unregistered"];
const COUNTRIES = ["India", "Singapore", "United States"];
const STATES = ["Maharashtra", "Delhi", "Karnataka", "Uttar Pradesh"];
const CITIES = ["Pune", "Mumbai", "Delhi", "Bengaluru"];
const STAFF_OPTIONS = ["1 – 4", "5 – 10", "11 – 20", "21+"];
const CHAIR_OPTIONS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];
const WORKING_DAY_OPTIONS = ["Mon – Sun", "Mon – Fri", "Mon – Sat"];
const OPEN_OPTIONS = ["08:00 AM", "09:00 AM", "10:00 AM", "11:00 AM", "12:00 PM"];
const CLOSE_OPTIONS = ["06:00 PM", "07:00 PM", "08:00 PM", "09:00 PM", "10:00 PM"];

function to24h(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value.trim());
  if (!match) return null;
  const h = Number(match[1]) % 12;
  return (h + (match[3].toUpperCase() === "PM" ? 12 : 0)) * 60 + Number(match[2]);
}

function validate(form: FormState): FormErrors {
  const errors: FormErrors = {};
  if (form.salonName.trim().length < 2) errors.salonName = "Enter your salon name.";
  if (!SALON_TYPES.includes(form.salonType)) errors.salonType = "Select a salon type.";
  if (!CATEGORIES.includes(form.category)) errors.category = "Select a business category.";
  if (form.gstType && !GST_TYPES.includes(form.gstType)) errors.gstType = "Select a valid GST type.";
  if (!form.country) errors.country = "Select a country.";
  if (!form.state) errors.state = "Select a state.";
  if (!form.city) errors.city = "Select a city.";
  if (form.address.trim().length < 5) errors.address = "Enter your full salon address.";
  if (!/^\d{6}$/.test(form.pincode.trim())) errors.pincode = "Enter a valid 6-digit pincode.";
  if (!/^\d{10}$/.test(form.phone.trim())) errors.phone = "Enter a valid 10-digit mobile number.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = "Enter a valid business email.";
  if (!form.staff) errors.staff = "Select number of staff.";
  if (!form.chairs) errors.chairs = "Select number of service chairs.";
  if (!form.workingDays) errors.workingDays = "Select working days.";
  const open = to24h(form.opening);
  const close = to24h(form.closing);
  if (open === null) errors.opening = "Select an opening time.";
  if (close === null) errors.closing = "Select a closing time.";
  if (open !== null && close !== null && close <= open) errors.closing = "Closing time must be after opening time.";
  return errors;
}

export function SalonSetupPage() {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [latitude, setLatitude] = useState<string | null>(null);
  const [longitude, setLongitude] = useState<string | null>(null);
  const [locationFetching, setLocationFetching] = useState(false);

  function set(key: keyof FormState, value: string) {
    const next = value;
    setForm((current) => ({ ...current, [key]: next }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setError("");
  }

  async function detectLocation() {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser. Enter your address manually.");
      return;
    }
    setLocationFetching(true);
    setError("");
    setStatus("Detecting your location…");
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 60000,
        });
      });
      const lat = String(position.coords.latitude);
      const lng = String(position.coords.longitude);
      setLatitude(lat);
      setLongitude(lng);
      setStatus("Location detected. You can edit the address below.");
      // Best-effort reverse geocoding to fill city/state/pincode.
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
          { headers: { Accept: "application/json" } }
        );
        if (res.ok) {
          const data = await res.json();
          const addr = data.address || {};
          setForm((current) => ({
            ...current,
            city: addr.city || addr.town || addr.village || current.city,
            state: addr.state || current.state,
            pincode: addr.postcode || current.pincode,
            address: addr.road || addr.suburb || current.address,
          }));
        }
      } catch {
        // Reverse geocoding is optional; detected coordinates still save.
      }
    } catch {
      setError("Unable to detect your location. Please enter your address manually.");
      setStatus("");
    } finally {
      setLocationFetching(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setStatus("");
    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setError("Please fix the highlighted fields.");
      return;
    }

    void (async () => {
      try {
        setStatus("Saving salon details…");
        await apiFetch("/api/v1/onboarding/salon", {
          method: "POST",
          body: JSON.stringify({
            ...form,
            salonName: form.salonName.trim(),
            address: form.address.trim(),
            pincode: form.pincode.trim(),
            phone: form.phone.trim(),
            email: form.email.trim(),
            timezone: "Asia/Kolkata",
            latitude: latitude ? Number(latitude) : undefined,
            longitude: longitude ? Number(longitude) : undefined,
          }),
        });
        router.push(`/onboarding/business-setup?salonType=${encodeURIComponent(form.salonType)}`);
      } catch (cause) {
        if (cause instanceof ApiRequestError && cause.status === 401) {
          router.push("/login");
          return;
        }
        setError(cause instanceof Error ? cause.message : "Unable to save salon.");
      }
    })();
  }

  return (
    <main className="ss-layout">
      <aside className="ss-side">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="ss-art" src="/onboarding/salon-art.jpg" alt="" />
        <div className="ss-brand">
          <Logo width={56} height={56} />
          <span>
            Salon<span className="ss-purple">Desk</span>
          </span>
        </div>
        <div className="ss-tagline">SALON BUSINESS OPERATING SYSTEM</div>
        <nav className="ss-steps" aria-label="Onboarding progress">
          <div className="ss-step active">
            <i>1</i>Create Account
          </div>
          <div className="ss-step">
            <i>2</i>Salon Setup
          </div>
          <div className="ss-step">
            <i>3</i>Get Started
          </div>
        </nav>
        <div className="ss-intro">
          <h1>
            Set up your salon
            <br />
            in a few minutes
          </h1>
          <p>
            Tell us about your salon and we’ll configure SalonStudio for your business.
          </p>
        </div>
      </aside>

      <form className="ss-panel" onSubmit={handleSubmit} noValidate>
        <header className="ss-heading">
          <div className="ss-tile">
            <Store aria-hidden="true" />
          </div>
          <div>
            <h1>Set up your salon</h1>
            <p>Complete the details below to create your salon on SalonStudio.</p>
          </div>
        </header>

        <section className="ss-section">
          <h2>
            <i>1</i>Salon Information
          </h2>
          <div className="ss-fields" style={{ "--cols": 2 } as CSSProperties}>
            <Field label="Salon Name" icon={Store} required error={errors.salonName}>
              <input
                value={form.salonName}
                onChange={(event) => set("salonName", event.target.value)}
                placeholder="e.g. Elite Unisex Salon"
                aria-invalid={Boolean(errors.salonName)}
              />
            </Field>
            <Field label="Salon Type" icon={Scissors} required error={errors.salonType}>
              <select
                value={form.salonType}
                onChange={(event) => set("salonType", event.target.value)}
                aria-invalid={Boolean(errors.salonType)}
              >
                <option value="">Select salon type</option>
                {SALON_TYPES.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </Field>
          </div>
          <div className="ss-fields" style={{ "--cols": 2 } as CSSProperties}>
            <Field label="Business Category" icon={Grid2x2} required error={errors.category}>
              <select
                value={form.category}
                onChange={(event) => set("category", event.target.value)}
                aria-invalid={Boolean(errors.category)}
              >
                <option value="">Select category</option>
                {CATEGORIES.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </Field>
            <Field label="GST Type" icon={FileText} error={errors.gstType}>
              <select
                value={form.gstType}
                onChange={(event) => set("gstType", event.target.value)}
              >
                <option value="">Select GST type</option>
                {GST_TYPES.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </Field>
          </div>
        </section>

        <section className="ss-section">
          <h2>
            <i>2</i>Location &amp; Contact
          </h2>
          <div className="ss-fields" style={{ "--cols": 1 } as CSSProperties}>
            <div className="ss-location-detect">
              <button
                type="button"
                onClick={detectLocation}
                disabled={locationFetching}
                className="ss-location-btn"
              >
                <LocateFixed size={17} aria-hidden="true" />
                {locationFetching ? "Detecting location…" : "Detect my location"}
              </button>
              {latitude && longitude && (
                <span className="ss-location-hint">
                  Detected: {Number(latitude).toFixed(4)}, {Number(longitude).toFixed(4)}
                </span>
              )}
            </div>
          </div>
          <div className="ss-fields" style={{ "--cols": 3 } as CSSProperties}>
            <Field label="Country" icon={MapPin} required error={errors.country}>
              <select
                value={form.country}
                onChange={(event) => set("country", event.target.value)}
                aria-invalid={Boolean(errors.country)}
              >
                <option value="">Select country</option>
                {COUNTRIES.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </Field>
            <Field label="State" icon={MapPin} required error={errors.state}>
              <select
                value={form.state}
                onChange={(event) => set("state", event.target.value)}
                aria-invalid={Boolean(errors.state)}
              >
                <option value="">Select state</option>
                {STATES.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </Field>
            <Field label="City" icon={Building2} required error={errors.city}>
              <select
                value={form.city}
                onChange={(event) => set("city", event.target.value)}
                aria-invalid={Boolean(errors.city)}
              >
                <option value="">Select city</option>
                {CITIES.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </Field>
          </div>
          <div className="ss-fields" style={{ "--cols": 1 } as CSSProperties}>
            <Field label="Full Address" icon={MapPin} required error={errors.address}>
              <input
                value={form.address}
                onChange={(event) => set("address", event.target.value)}
                placeholder="Enter full salon address"
                aria-invalid={Boolean(errors.address)}
              />
            </Field>
          </div>
          <div className="ss-fields" style={{ "--cols": 3 } as CSSProperties}>
            <Field label="Pincode" icon={FileText} required error={errors.pincode}>
              <input
                value={form.pincode}
                onChange={(event) => set("pincode", event.target.value.replace(/\D/g, "").slice(0, 6))}
                maxLength={6}
                inputMode="numeric"
                placeholder="6-digit pincode"
                aria-invalid={Boolean(errors.pincode)}
              />
            </Field>
            <Field label="Business Phone / Mobile" icon={Phone} required error={errors.phone}>
              <input
                type="tel"
                value={form.phone}
                onChange={(event) => set("phone", event.target.value.replace(/\D/g, "").slice(0, 10))}
                maxLength={10}
                inputMode="numeric"
                placeholder="10-digit mobile number"
                aria-invalid={Boolean(errors.phone)}
              />
            </Field>
            <Field label="Business Email" icon={Mail} required error={errors.email}>
              <input
                type="email"
                value={form.email}
                onChange={(event) => set("email", event.target.value)}
                placeholder="salon@example.com"
                aria-invalid={Boolean(errors.email)}
              />
            </Field>
          </div>
        </section>

        <section className="ss-section">
          <h2>
            <i>3</i>Business Setup
          </h2>
          <div className="ss-fields" style={{ "--cols": 3 } as CSSProperties}>
            <Field label="Number of Staff" icon={Users} required error={errors.staff}>
              <select
                value={form.staff}
                onChange={(event) => set("staff", event.target.value)}
                aria-invalid={Boolean(errors.staff)}
              >
                <option value="">Select staff count</option>
                {STAFF_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </Field>
            <Field label="Number of Service Chairs" icon={Armchair} required error={errors.chairs}>
              <select
                value={form.chairs}
                onChange={(event) => set("chairs", event.target.value)}
                aria-invalid={Boolean(errors.chairs)}
              >
                <option value="">Select chairs</option>
                {CHAIR_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </Field>
            <Field label="Working Days" icon={CalendarDays} required error={errors.workingDays}>
              <select
                value={form.workingDays}
                onChange={(event) => set("workingDays", event.target.value)}
                aria-invalid={Boolean(errors.workingDays)}
              >
                <option value="">Select working days</option>
                {WORKING_DAY_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </Field>
          </div>
          <div className="ss-hours">
            <label className="ss-field">
              Business Hours <b>*</b>
              <span className="ss-control" style={errors.opening ? { borderColor: "#b91c1c" } : undefined}>
                <Clock aria-hidden="true" />
                <select
                  value={form.opening}
                  onChange={(event) => set("opening", event.target.value)}
                  aria-invalid={Boolean(errors.opening)}
                >
                  <option value="">Opening time</option>
                  {OPEN_OPTIONS.map((time) => <option key={time}>{time}</option>)}
                </select>
              </span>
              {errors.opening && <span className="ss-error" style={{ display: "block", marginTop: 4 }}>{errors.opening}</span>}
            </label>
            <span className="ss-dash">–</span>
            <label className="ss-field">
              &nbsp;
              <span className="ss-control" style={errors.closing ? { borderColor: "#b91c1c" } : undefined}>
                <Clock aria-hidden="true" />
                <select
                  value={form.closing}
                  onChange={(event) => set("closing", event.target.value)}
                  aria-invalid={Boolean(errors.closing)}
                >
                  <option value="">Closing time</option>
                  {CLOSE_OPTIONS.map((time) => <option key={time}>{time}</option>)}
                </select>
              </span>
              {errors.closing && <span className="ss-error" style={{ display: "block", marginTop: 4 }}>{errors.closing}</span>}
            </label>
          </div>
        </section>

        <div className={error ? "ss-error" : "ss-status"} role="status">
          {error || status}
        </div>

        <footer className="ss-footer">
          <button type="button" onClick={() => router.back()}>
            ‹ Back
          </button>
          <button className="ss-primary" type="submit">
            Create Salon &amp; Continue →
          </button>
        </footer>
      </form>
    </main>
  );
}
