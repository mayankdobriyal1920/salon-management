"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  BarChart3,
  CalendarDays,
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  Mail,
  LocateIcon,
  Store,
  User,
  Users,
} from "lucide-react";
import { AuthShell } from "./auth-shell";
import { OtpModal } from "./otp-modal";
import {
  publicFetch,
  saveSession,
  type AuthResponse,
  type VerificationResponse,
} from "@/lib/auth-client";

type FieldErrors = {
  fullName?: string;
  salonName?: string;
  email?: string;
  password?: string;
  terms?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
};

const features = [
  { icon: CalendarDays, label: "Appointments & Walk-ins" },
  { icon: Users, label: "Customer CRM & History" },
  { icon: CreditCard, label: "Billing & Payments (GST)" },
  { icon: BarChart3, label: "Reports & Business Insights" },
];

export function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [salonName, setSalonName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [terms, setTerms] = useState(false);
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [pincode, setPincode] = useState("");
  const [latitude, setLatitude] = useState<string | null>(null);
  const [longitude, setLongitude] = useState<string | null>(null);
  const [locationFetching, setLocationFetching] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [otp, setOtp] = useState<{
    verificationToken: string;
    email: string;
  } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const nextErrors: FieldErrors = {};
    if (!fullName.trim()) nextErrors.fullName = "Full name is required.";
    if (!salonName.trim()) nextErrors.salonName = "Salon name is required.";
    if (!email.trim()) nextErrors.email = "Email address is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      nextErrors.email = "Enter a valid email address.";
    if (!password) nextErrors.password = "Password is required.";
    else if (password.length < 8)
      nextErrors.password = "Password must be at least 8 characters.";
    if (!terms) nextErrors.terms = "Please accept the terms to continue.";
    setErrors(nextErrors);
    setMessage("");
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const body = await publicFetch<VerificationResponse | AuthResponse>(
        "/api/v1/auth/register",
        {
          method: "POST",
          body: JSON.stringify({
            fullName: fullName.trim(),
            salonName: salonName.trim(),
            email: email.trim(),
            password,
            acceptedTerms: terms,
            address: address.trim() || undefined,
            city: city.trim() || undefined,
            state: state.trim() || undefined,
            pincode: pincode.trim() || undefined,
            latitude,
            longitude,
          }),
        }
      );
      if ("verificationToken" in body) {
        setOtp({ verificationToken: body.verificationToken, email: body.email });
        setMessage("");
      } else if (body.token) {
        // Backwards compatibility with an API that skips verification.
        saveSession(body);
        router.push("/onboarding");
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to sign up. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function useMyLocation() {
    if (!navigator.geolocation) {
      setMessage("Geolocation is not supported by your browser.");
      return;
    }
    setLocationFetching(true);
    setMessage("");
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        });
      });
      setLatitude(String(position.coords.latitude));
      setLongitude(String(position.coords.longitude));
      setMessage("Location detected automatically.");
    } catch {
      setMessage("Unable to detect your location. Please enter address manually.");
    } finally {
      setLocationFetching(false);
    }
  }

  return (
    <>
    <AuthShell
      headlineBefore="The complete business platform"
      headlineAccent="for salons"
      body="Manage appointments, customers, staff, billing, inventory and grow your salon business — all in one place."
      features={features}
    >
      <h2>Create your account</h2>
      <p className="auth-subtitle">
        Get started with SalonStudio and run your salon business digitally in minutes.
      </p>

      {message && (
        <div className="auth-alert" role="alert">
          {message}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <label className="auth-field">
          <span>Full name</span>
          <div className="auth-input-wrap">
            <User size={19} aria-hidden="true" />
            <input
              name="fullName"
              autoComplete="name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="Enter your full name"
              aria-invalid={Boolean(errors.fullName)}
            />
          </div>
          {errors.fullName && (
            <p className="auth-error">{errors.fullName}</p>
          )}
        </label>

        <label className="auth-field">
          <span>Salon name</span>
          <div className="auth-input-wrap">
            <Store size={19} aria-hidden="true" />
            <input
              name="salonName"
              autoComplete="organization"
              value={salonName}
              onChange={(event) => setSalonName(event.target.value)}
              placeholder="Enter your salon name"
              aria-invalid={Boolean(errors.salonName)}
            />
          </div>
          {errors.salonName && (
            <p className="auth-error">{errors.salonName}</p>
          )}
        </label>

        <label className="auth-field">
          <span>Email address</span>
          <div className="auth-input-wrap">
            <Mail size={19} aria-hidden="true" />
            <input
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Enter your email address"
              aria-invalid={Boolean(errors.email)}
            />
          </div>
          {errors.email && <p className="auth-error">{errors.email}</p>}
        </label>

        <label className="auth-field">
          <span>Salon address</span>
          <div className="auth-input-wrap">
            <LocateIcon size={19} aria-hidden="true" />
            <input
              name="address"
              autoComplete="street-address"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Enter your salon address"
              aria-invalid={Boolean(errors.address)}
            />
          </div>
          {errors.address && (
            <p className="auth-error">{errors.address}</p>
          )}
        </label>

        <div className="auth-field">
          <span>City / State / Pincode</span>
          <div className="auth-input-wrap auth-input-row">
            <input
              name="city"
              autoComplete="address-level2"
              value={city}
              onChange={(event) => setCity(event.target.value)}
              placeholder="City"
              aria-invalid={Boolean(errors.city)}
            />
            <input
              name="state"
              autoComplete="address-level1"
              value={state}
              onChange={(event) => setState(event.target.value)}
              placeholder="State"
              aria-invalid={Boolean(errors.state)}
            />
            <input
              name="pincode"
              autoComplete="postal-code"
              value={pincode}
              onChange={(event) => setPincode(event.target.value)}
              placeholder="Pincode"
              aria-invalid={Boolean(errors.pincode)}
            />
          </div>
          {errors.city && <p className="auth-error">{errors.city}</p>}
          {errors.state && <p className="auth-error">{errors.state}</p>}
          {errors.pincode && <p className="auth-error">{errors.pincode}</p>}
        </div>

        <label className="auth-field">
          <span>Location</span>
          <div className="auth-input-wrap">
            <button
              type="button"
              onClick={useMyLocation}
              disabled={locationFetching}
              className="auth-location-btn"
            >
              {locationFetching ? (
                <LocateIcon size={16} className="auth-spin" aria-hidden="true" />
              ) : (
                <LocateIcon size={16} aria-hidden="true" />
              )}
              {locationFetching ? "Detecting…" : "Use my location"}
            </button>
            {latitude && longitude && (
              <span className="auth-location-hint">
                {latitude.slice(0, 7)}, {longitude.slice(0, 7)}
              </span>
            )}
          </div>
        </label>

        <label className="auth-field">
          <span>Password</span>
          <div className="auth-input-wrap">
            <Lock size={19} aria-hidden="true" />
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Create a password (min 8 characters)"
              aria-invalid={Boolean(errors.password)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
            >
              {showPassword ? (
                <EyeOff size={19} aria-hidden="true" />
              ) : (
                <Eye size={19} aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.password && <p className="auth-error">{errors.password}</p>}
        </label>

        <label className="auth-terms">
          <input
            type="checkbox"
            checked={terms}
            onChange={(event) => setTerms(event.target.checked)}
            aria-invalid={Boolean(errors.terms)}
          />
          <span>
            I agree to the <Link href="/terms">Terms of Service</Link> and{" "}
            <Link href="/privacy">Privacy Policy</Link>
          </span>
        </label>
        {errors.terms && <p className="auth-error">{errors.terms}</p>}

        <button className="auth-primary" type="submit" disabled={submitting}>
          {submitting ? "Creating account…" : "Sign up"}
        </button>
      </form>

      <p className="auth-footer">
        Already have an account? <Link href="/login">Log in</Link>
      </p>
    </AuthShell>
    {otp && (
      <OtpModal
        email={otp.email}
        verificationToken={otp.verificationToken}
        onClose={() => setOtp(null)}
        onVerified={(session) => {
          saveSession(session);
          router.push("/onboarding");
        }}
      />
    )}
    </>
  );
}
