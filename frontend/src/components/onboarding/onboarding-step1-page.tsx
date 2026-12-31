"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Calendar, LocateFixed, MapPin, Phone, Mail, Scissors } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { ApiRequestError, apiFetch } from "@/lib/auth-client";
import "../../styles/onboarding-step1.css";

const SALON_TYPES = ["Unisex Salon", "Men's Salon", "Women's Salon", "Spa"];
const BUSINESS_CATEGORIES = ["Hair, Beauty & Grooming", "Hair", "Beauty", "Spa"];
const GST_TYPES = ["Registered (with GST)", "Unregistered"];
const COUNTRIES = ["India", "Singapore", "United States"];
const STATES = ["Maharashtra", "Delhi", "Karnataka", "Uttar Pradesh"];
const CITIES = ["Pune", "Mumbai", "Delhi", "Bengaluru"];
const STAFF_OPTIONS = ["5 – 10", "1 – 4", "11 – 20", "21+"];
const CHAIR_OPTIONS = ["4", "1", "2", "3", "5", "6", "7", "8", "9", "10"];
const WORKING_DAY_OPTIONS = ["Mon – Sun", "Mon – Fri", "Mon – Sat"];
const OPEN_OPTIONS = ["10:00 AM", "08:00 AM", "09:00 AM", "11:00 AM", "12:00 PM"];
const CLOSE_OPTIONS = ["09:00 PM", "06:00 PM", "07:00 PM", "08:00 PM", "10:00 PM"];

const Svg = ({ children }: { children?: React.ReactNode }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

export function OnboardingStep1Page() {
  const router = useRouter();
  const [salonName, setSalonName] = useState("Elite Unisex Salon");
  const [salonType, setSalonType] = useState("Unisex Salon");
  const [category, setCategory] = useState("Hair, Beauty & Grooming");
  const [gstType, setGstType] = useState("Registered (with GST)");
  const [country, setCountry] = useState("India");
  const [state, setState] = useState("Maharashtra");
  const [city, setCity] = useState("Pune");
  const [address, setAddress] = useState("Shop No. 12, phoenix Market, Kothrud, Pune – 411038");
  const [pincode, setPincode] = useState("411038");
  const [phone, setPhone] = useState("+91 98765 43210");
  const [email, setEmail] = useState("hello@eliteunisexsalon.in");
  const [staff, setStaff] = useState("5 – 10");
  const [chairs, setChairs] = useState("4");
  const [workingDays, setWorkingDays] = useState("Mon – Sun");
  const [openTime, setOpenTime] = useState("10:00 AM");
  const [closeTime, setCloseTime] = useState("09:00 PM");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [latitude, setLatitude] = useState<string | null>(null);
  const [longitude, setLongitude] = useState<string | null>(null);
  const [locationFetching, setLocationFetching] = useState(false);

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
          setCity(addr.city || addr.town || addr.village || city);
          setState(addr.state || state);
          setPincode(addr.postcode || pincode);
          setAddress(addr.road || addr.suburb || address);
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
    const errors: string[] = [];
    if (!salonName.trim()) errors.push("Salon name is required.");
    if (!category) errors.push("Business category is required.");
    if (!country) errors.push("Country is required.");
    if (!state) errors.push("State is required.");
    if (!city) errors.push("City is required.");
    if (!address.trim()) errors.push("Full address is required.");
    if (!pincode.trim()) errors.push("Pincode is required.");
    if (!phone.trim()) errors.push("Business phone is required.");
    if (!email.trim()) errors.push("Business email is required.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      errors.push("Enter a valid email address.");
    if (!staff) errors.push("Number of staff is required.");
    if (!chairs) errors.push("Number of service chairs is required.");
    if (!workingDays) errors.push("Working days is required.");
    if (!openTime) errors.push("Opening time is required.");
    if (!closeTime) errors.push("Closing time is required.");
    if (errors.length > 0) {
      setMessage(errors.join(" · "));
      return;
    }
    void (async () => {
      try {
        setSubmitting(true);
        setStatus("Saving salon details…");
        await apiFetch("/api/v1/onboarding/salon-setup", {
          method: "POST",
          body: JSON.stringify({
            salonName: salonName.trim(),
            salonType,
            category,
            gstType,
            country,
            state,
            city,
            address: address.trim(),
            pincode: pincode.trim(),
            phone: phone.trim(),
            email: email.trim(),
            staff,
            chairs,
            workingDays,
            openingTime: openTime,
            closingTime: closeTime,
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
                  value={salonName}
                  onChange={(e) => setSalonName(e.target.value)}
                  required
                />
              </span>
            </label>
            <label>
              Salon Type <span className="os-req">*</span>
              <span className="os-control">
                <Scissors size={21} />
                <select value={salonType} onChange={(e) => setSalonType(e.target.value)} required>
                  {SALON_TYPES.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </span>
            </label>
          </div>
          <div className="os-fields" style={{ "--cols": "2" } as React.CSSProperties}>
            <label>
              Business Category <span className="os-req">*</span>
              <span className="os-control">
                <Calendar size={21} />
                <select value={category} onChange={(e) => setCategory(e.target.value)} required>
                  {BUSINESS_CATEGORIES.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </span>
            </label>
            <label>
              GST Type <span className="os-control">
                <Mail size={21} />
                <select value={gstType} onChange={(e) => setGstType(e.target.value)}>
                  {GST_TYPES.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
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
                <select value={country} onChange={(e) => setCountry(e.target.value)} required>
                  {COUNTRIES.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </span>
            </label>
            <label>
              State <span className="os-req">*</span>
              <span className="os-control">
                <MapPin size={21} />
                <select value={state} onChange={(e) => setState(e.target.value)} required>
                  {STATES.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </span>
            </label>
            <label>
              City <span className="os-req">*</span>
              <span className="os-control">
                <MapPin size={21} />
                <select value={city} onChange={(e) => setCity(e.target.value)} required>
                  {CITIES.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </span>
            </label>
          </div>
          <div className="os-fields" style={{ "--cols": "1" } as React.CSSProperties}>
            <label>
              Full Address <span className="os-req">*</span>
              <span className="os-control">
                <MapPin size={21} />
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  required
                />
              </span>
            </label>
          </div>
          <div className="os-fields" style={{ "--cols": "3" } as React.CSSProperties}>
            <label>
              Pincode <span className="os-req">*</span>
              <span className="os-control">
                <Mail size={21} />
                <input
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  required
                />
              </span>
            </label>
            <label>
              Business Phone / Mobile <span className="os-req">*</span>
              <span className="os-control">
                <Phone size={21} />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </span>
            </label>
            <label>
              Business Email <span className="os-req">*</span>
              <span className="os-control">
                <Mail size={21} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </span>
            </label>
          </div>
        </section>

        <section className="os-section">
          <h2 className="os-section-title">
            <i>3</i>Business Setup
          </h2>
          <div className="os-fields" style={{ "--cols": "3" } as React.CSSProperties}>
            <label>
              Number of Staff <span className="os-req">*</span>
              <span className="os-control">
                <Calendar size={21} />
                <select value={staff} onChange={(e) => setStaff(e.target.value)} required>
                  {STAFF_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </span>
            </label>
            <label>
              Number of Service Chairs <span className="os-req">*</span>
              <span className="os-control">
                <Calendar size={21} />
                <select value={chairs} onChange={(e) => setChairs(e.target.value)} required>
                  {CHAIR_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </span>
            </label>
            <label>
              Working Days <span className="os-req">*</span>
              <span className="os-control">
                <Calendar size={21} />
                <select value={workingDays} onChange={(e) => setWorkingDays(e.target.value)} required>
                  {WORKING_DAY_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </span>
            </label>
          </div>
          <div className="os-hours">
            <label>
              Business Hours <span className="os-req">*</span>
              <span className="os-control">
                <Calendar size={21} />
                <select value={openTime} onChange={(e) => setOpenTime(e.target.value)} required>
                  {OPEN_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </span>
            </label>
            <span className="os-dash">–</span>
            <label>
              &nbsp;
              <span className="os-control">
                <Calendar size={21} />
                <select value={closeTime} onChange={(e) => setCloseTime(e.target.value)}>
                  {CLOSE_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </span>
            </label>
          </div>
        </section>

        <footer className="os-footer">
          <Link
            href="/onboarding"
            className="button os-back"
            onClick={() => router.back()}
          >
            ‹ Back
          </Link>
          <button className="button os-primary" type="submit" disabled={submitting}>
            {submitting ? "Creating…" : "Create Salon & Continue →"}
          </button>
        </footer>

        {message && <p className="os-error" role="alert">{message}</p>}
        {status && <p className="os-status" role="status">{status}</p>}
      </form>
    </main>
  );
}
