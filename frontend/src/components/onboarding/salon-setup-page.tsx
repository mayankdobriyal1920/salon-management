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
  children,
}: {
  label: string;
  icon: LucideIcon;
  required?: boolean;
  cols?: number;
  children: ReactNode;
}) {
  return (
    <label
      className="ss-field"
      style={cols ? ({ "--cols": cols } as CSSProperties) : undefined}
    >
      {label} {required && <b>*</b>}
      <span className="ss-control">
        <Icon aria-hidden="true" />
        {children}
      </span>
    </label>
  );
}

export function SalonSetupPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    salonName: "Elite Unisex Salon",
    salonType: "Unisex Salon",
    category: "Hair, Beauty & Grooming",
    gstType: "Registered (with GST)",
    country: "India",
    state: "Maharashtra",
    city: "Pune",
    address: "Shop No. 12, phoenix Market, Kothrud, Pune – 411038",
    pincode: "411038",
    phone: "+91 98765 43210",
    email: "hello@eliteunisexsalon.in",
    staff: "5 – 10",
    chairs: "4",
    workingDays: "Mon – Sun",
    opening: "10:00 AM",
    closing: "09:00 PM",
  });
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [latitude, setLatitude] = useState<string | null>(null);
  const [longitude, setLongitude] = useState<string | null>(null);
  const [locationFetching, setLocationFetching] = useState(false);

  function set(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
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
      // Best-effort reverse geocoding to prefill city/state/pincode.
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
    const requiredKeys: (keyof typeof form)[] = [
      "salonName",
      "salonType",
      "category",
      "country",
      "state",
      "city",
      "address",
      "pincode",
      "phone",
      "email",
      "staff",
      "chairs",
      "workingDays",
      "opening",
    ];
    const missing = requiredKeys.filter((key) => !form[key].trim());
    if (missing.length > 0) {
      setError("Please complete all required fields.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setError("Enter a valid business email address.");
      return;
    }
    if (!/^\d{6}$/.test(form.pincode)) {
      setError("Pincode must be 6 digits.");
      return;
    }

    void (async () => {
      try {
        setStatus("Saving salon details…");
        await apiFetch("/api/v1/onboarding/salon", {
          method: "POST",
          body: JSON.stringify({
            ...form,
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
            <Field label="Salon Name" icon={Store} required>
              <input
                value={form.salonName}
                onChange={(event) => set("salonName", event.target.value)}
              />
            </Field>
            <Field label="Salon Type" icon={Scissors} required>
              <select
                value={form.salonType}
                onChange={(event) => set("salonType", event.target.value)}
              >
                <option>Unisex Salon</option>
                <option>Men’s Salon</option>
                <option>Women’s Salon</option>
                <option>Spa</option>
              </select>
            </Field>
          </div>
          <div className="ss-fields" style={{ "--cols": 2 } as CSSProperties}>
            <Field label="Business Category" icon={Grid2x2} required>
              <select
                value={form.category}
                onChange={(event) => set("category", event.target.value)}
              >
                <option>Hair, Beauty &amp; Grooming</option>
                <option>Hair</option>
                <option>Beauty</option>
                <option>Spa</option>
              </select>
            </Field>
            <Field label="GST Type" icon={FileText}>
              <select
                value={form.gstType}
                onChange={(event) => set("gstType", event.target.value)}
              >
                <option>Registered (with GST)</option>
                <option>Unregistered</option>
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
            <Field label="Country" icon={MapPin} required>
              <select
                value={form.country}
                onChange={(event) => set("country", event.target.value)}
              >
                <option>India</option>
                <option>Singapore</option>
                <option>United States</option>
              </select>
            </Field>
            <Field label="State" icon={MapPin} required>
              <select
                value={form.state}
                onChange={(event) => set("state", event.target.value)}
              >
                <option>Maharashtra</option>
                <option>Delhi</option>
                <option>Karnataka</option>
                <option>Uttar Pradesh</option>
              </select>
            </Field>
            <Field label="City" icon={Building2} required>
              <select
                value={form.city}
                onChange={(event) => set("city", event.target.value)}
              >
                <option>Pune</option>
                <option>Mumbai</option>
                <option>Delhi</option>
                <option>Bengaluru</option>
              </select>
            </Field>
          </div>
          <div className="ss-fields" style={{ "--cols": 1 } as CSSProperties}>
            <Field label="Full Address" icon={MapPin} required>
              <input
                value={form.address}
                onChange={(event) => set("address", event.target.value)}
              />
            </Field>
          </div>
          <div className="ss-fields" style={{ "--cols": 3 } as CSSProperties}>
            <Field label="Pincode" icon={FileText} required>
              <input
                value={form.pincode}
                onChange={(event) => set("pincode", event.target.value)}
              />
            </Field>
            <Field label="Business Phone / Mobile" icon={Phone} required>
              <input
                type="tel"
                value={form.phone}
                onChange={(event) => set("phone", event.target.value)}
              />
            </Field>
            <Field label="Business Email" icon={Mail} required>
              <input
                type="email"
                value={form.email}
                onChange={(event) => set("email", event.target.value)}
              />
            </Field>
          </div>
        </section>

        <section className="ss-section">
          <h2>
            <i>3</i>Business Setup
          </h2>
          <div className="ss-fields" style={{ "--cols": 3 } as CSSProperties}>
            <Field label="Number of Staff" icon={Users} required>
              <select
                value={form.staff}
                onChange={(event) => set("staff", event.target.value)}
              >
                <option>5 – 10</option>
                <option>1 – 4</option>
                <option>11 – 20</option>
                <option>21+</option>
              </select>
            </Field>
            <Field label="Number of Service Chairs" icon={Armchair} required>
              <select
                value={form.chairs}
                onChange={(event) => set("chairs", event.target.value)}
              >
                {["4", "1", "2", "3", "5", "6", "7", "8", "9", "10"].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </Field>
            <Field label="Working Days" icon={CalendarDays} required>
              <select
                value={form.workingDays}
                onChange={(event) => set("workingDays", event.target.value)}
              >
                <option>Mon – Sun</option>
                <option>Mon – Fri</option>
                <option>Mon – Sat</option>
              </select>
            </Field>
          </div>
          <div className="ss-hours">
            <label className="ss-field">
              Business Hours <b>*</b>
              <span className="ss-control">
                <Clock aria-hidden="true" />
                <select
                  value={form.opening}
                  onChange={(event) => set("opening", event.target.value)}
                >
                  {["10:00 AM", "08:00 AM", "09:00 AM", "11:00 AM", "12:00 PM"].map(
                    (time) => (
                      <option key={time}>{time}</option>
                    ),
                  )}
                </select>
              </span>
            </label>
            <span className="ss-dash">–</span>
            <label className="ss-field">
              &nbsp;
              <span className="ss-control">
                <Clock aria-hidden="true" />
                <select
                  value={form.closing}
                  onChange={(event) => set("closing", event.target.value)}
                >
                  {["09:00 PM", "06:00 PM", "07:00 PM", "08:00 PM", "10:00 PM"].map(
                    (time) => (
                      <option key={time}>{time}</option>
                    ),
                  )}
                </select>
              </span>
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
