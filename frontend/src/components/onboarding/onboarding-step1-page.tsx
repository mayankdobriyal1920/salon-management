"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Building2, LocateFixed, MapPin, Phone, Mail, Scissors, FileText, Grid2x2 } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { ApiRequestError, apiFetch } from "@/lib/auth-client";
import "../../styles/onboarding-step1.css";

const SALON_TYPES = ["Unisex Salon", "Men's Salon", "Women's Salon", "Spa"];
const BUSINESS_CATEGORIES = ["Hair, Beauty & Grooming", "Hair", "Beauty", "Spa"];
const GST_TYPES = ["Registered (with GST)", "Unregistered"];
const COUNTRIES = ["India", "Singapore", "United States"];
const STATES = ["Maharashtra", "Delhi", "Karnataka", "Uttar Pradesh"];
const CITIES = ["Pune", "Mumbai", "Delhi", "Bengaluru"];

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
};

type FormErrors = Partial<Record<keyof FormState, string>>;

function validate(form: FormState): FormErrors {
  const errors: FormErrors = {};
  if (form.salonName.trim().length < 2) errors.salonName = "Enter your salon name.";
  if (!SALON_TYPES.includes(form.salonType)) errors.salonType = "Select a salon type.";
  if (!BUSINESS_CATEGORIES.includes(form.category)) errors.category = "Select a business category.";
  if (form.gstType && !GST_TYPES.includes(form.gstType)) errors.gstType = "Select a valid GST type.";
  if (!form.country) errors.country = "Select a country.";
  if (!form.state) errors.state = "Select a state.";
  if (!form.city) errors.city = "Select a city.";
  if (form.address.trim().length < 5) errors.address = "Enter your full salon address.";
  if (!/^\d{6}$/.test(form.pincode.trim())) errors.pincode = "Enter a valid 6-digit pincode.";
  if (!/^\d{10}$/.test(form.phone.trim())) errors.phone = "Enter a valid 10-digit mobile number.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = "Enter a valid business email.";
  return errors;
}

export function OnboardingStep1Page() {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [latitude, setLatitude] = useState<string | null>(null);
  const [longitude, setLongitude] = useState<string | null>(null);
  const [locationFetching, setLocationFetching] = useState(false);

  function set(key: keyof FormState, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setMessage("");
  }

  async function detectLocation() {
    if (!navigator.geolocation) {
      setMessage("Geolocation is not supported by your browser. Enter your address manually.");
      return;
    }
    setLocationFetching(true);
    setMessage("");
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
      setStatus("Location detected.");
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
        // Reverse geocoding optional
      }
    } catch {
      setMessage("Unable to detect your location. Please enter your address manually.");
      setStatus("");
    } finally {
      setLocationFetching(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setStatus("");
    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setMessage("Please fix the highlighted fields.");
      return;
    }
    void (async () => {
      try {
        setSubmitting(true);
        setStatus("Saving salon details…");
        await apiFetch("/api/v1/onboarding/salon-setup", {
          method: "POST",
          body: JSON.stringify({
            ...form,
            salonName: form.salonName.trim(),
            address: form.address.trim(),
            pincode: form.pincode.trim(),
            phone: form.phone.trim(),
            email: form.email.trim(),
            latitude: latitude ? Number(latitude) : undefined,
            longitude: longitude ? Number(longitude) : undefined,
          }),
        });
        router.push("/onboarding/business-setup");
      } catch (cause) {
        if (cause instanceof ApiRequestError && cause.status === 401) {
          router.push("/login");
          return;
        }
        setMessage(
          cause instanceof Error ? cause.message : "Unable to save setup.",
        );
      } finally {
        setSubmitting(false);
      }
    })();
  }

  return (
    <main className="os-layout">
      <aside className="os-side">
        <img
          className="os-art"
          src="/onboarding/salon-hero.jpg"
          alt="Purple salon interior"
          decoding="async"
          loading="lazy"
        />
        <div className="os-brand">
          <Logo width={64} height={64} />
          <span>Salon<span className="os-purple">Desk</span></span>
        </div>
        <p className="os-tagline">SALON BUSINESS OPERATING SYSTEM</p>
        <nav className="os-steps" aria-label="Onboarding progress">
          <div className="os-step">
            <i>1</i>Create Account
          </div>
          <div className="os-step">
            <i>2</i>Salon Setup
          </div>
          <div className="os-step">
            <i>3</i>Get Started
          </div>
        </nav>
        <div className="os-intro">
          <h1>Set up your salon<br /> in a few minutes</h1>
          <p>Tell us about your salon and we’ll configure SalonStudio for your business.</p>
        </div>
      </aside>

      <form className="os-panel" onSubmit={handleSubmit} noValidate>
        <header className="os-heading">
          <div className="os-tile">
            <Logo width={78} height={74} />
          </div>
          <div>
            <h1>Set up your salon</h1>
            <p>Complete the details below to create your salon on SalonStudio.</p>
          </div>
        </header>

        <section className="os-section">
          <h2 className="os-section-title">
            <i>1</i>Salon Information
          </h2>
          <div className="os-fields" style={{ "--cols": "2" } as React.CSSProperties}>
            <label>
              Salon Name <span className="os-req">*</span>
              <span className="os-control">
                <MapPin size={21} />
                <input
                  type="text"
                  value={form.salonName}
                  onChange={(e) => set("salonName", e.target.value)}
                  placeholder="e.g. Elite Unisex Salon"
                  required
                />
              </span>
              {errors.salonName && <span className="os-req">{errors.salonName}</span>}
            </label>
            <label>
              Salon Type <span className="os-req">*</span>
              <span className="os-control">
                <Scissors size={21} />
                <select value={form.salonType} onChange={(e) => set("salonType", e.target.value)} required>
                  <option value="">Select salon type</option>
                  {SALON_TYPES.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </span>
              {errors.salonType && <span className="os-req">{errors.salonType}</span>}
            </label>
          </div>
          <div className="os-fields" style={{ "--cols": "2" } as React.CSSProperties}>
            <label>
              Business Category <span className="os-req">*</span>
              <span className="os-control">
                <Grid2x2 size={21} />
                <select value={form.category} onChange={(e) => set("category", e.target.value)} required>
                  <option value="">Select category</option>
                  {BUSINESS_CATEGORIES.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </span>
              {errors.category && <span className="os-req">{errors.category}</span>}
            </label>
            <label>
              GST Type
              <span className="os-control">
                <FileText size={21} />
                <select value={form.gstType} onChange={(e) => set("gstType", e.target.value)}>
                  <option value="">Select GST type</option>
                  {GST_TYPES.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </span>
            </label>
          </div>
        </section>

        <section className="os-section">
          <h2 className="os-section-title">
            <i>2</i>Location &amp; Contact
          </h2>
          <div className="os-location-detect">
            <button
              type="button"
              onClick={detectLocation}
              disabled={locationFetching}
              className="os-location-btn"
            >
              <LocateFixed size={17} aria-hidden="true" />
              {locationFetching ? "Detecting location…" : "Detect my location"}
            </button>
            {latitude && longitude && (
              <span className="os-location-hint">
                Detected: {Number(latitude).toFixed(4)}, {Number(longitude).toFixed(4)}
              </span>
            )}
          </div>
          <div className="os-fields" style={{ "--cols": "3" } as React.CSSProperties}>
            <label>
              Country <span className="os-req">*</span>
              <span className="os-control">
                <MapPin size={21} />
                <select value={form.country} onChange={(e) => set("country", e.target.value)} required>
                  <option value="">Select country</option>
                  {COUNTRIES.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </span>
              {errors.country && <span className="os-req">{errors.country}</span>}
            </label>
            <label>
              State <span className="os-req">*</span>
              <span className="os-control">
                <MapPin size={21} />
                <select value={form.state} onChange={(e) => set("state", e.target.value)} required>
                  <option value="">Select state</option>
                  {STATES.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </span>
              {errors.state && <span className="os-req">{errors.state}</span>}
            </label>
            <label>
              City <span className="os-req">*</span>
              <span className="os-control">
                <Building2 size={21} />
                <select value={form.city} onChange={(e) => set("city", e.target.value)} required>
                  <option value="">Select city</option>
                  {CITIES.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </span>
              {errors.city && <span className="os-req">{errors.city}</span>}
            </label>
          </div>
          <div className="os-fields" style={{ "--cols": "2" } as React.CSSProperties}>
            <label>
              Full Address <span className="os-req">*</span>
              <span className="os-control">
                <MapPin size={21} />
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => set("address", e.target.value)}
                  placeholder="Enter full salon address"
                  required
                />
              </span>
              {errors.address && <span className="os-req">{errors.address}</span>}
            </label>
            <label>
              Pincode <span className="os-req">*</span>
              <span className="os-control">
                <FileText size={21} />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={form.pincode}
                  onChange={(e) => set("pincode", e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="6-digit pincode"
                  required
                />
              </span>
              {errors.pincode && <span className="os-req">{errors.pincode}</span>}
            </label>
          </div>
          <div className="os-fields" style={{ "--cols": "2" } as React.CSSProperties}>
            <label>
              Business Phone / Mobile <span className="os-req">*</span>
              <span className="os-control">
                <Phone size={21} />
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="10-digit mobile number"
                  required
                />
              </span>
              {errors.phone && <span className="os-req">{errors.phone}</span>}
            </label>
            <label>
              Business Email <span className="os-req">*</span>
              <span className="os-control">
                <Mail size={21} />
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  placeholder="salon@example.com"
                  required
                />
              </span>
              {errors.email && <span className="os-req">{errors.email}</span>}
            </label>
          </div>
        </section>

        <div className={message || status ? "os-error" : ""} role="status">
          {message || status}
        </div>

        <footer className="os-footer">
          <button type="button" onClick={() => router.back()}>‹ Back</button>
          <button className="os-primary" type="submit" disabled={submitting}>
            {submitting ? "Saving…" : "Create Salon & Continue →"}
          </button>
        </footer>
      </form>
    </main>
  );
}
