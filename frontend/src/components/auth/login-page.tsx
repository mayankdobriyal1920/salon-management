"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Scissors,
  Sparkles,
  Users,
} from "lucide-react";

const features = [
  { icon: CalendarDays, label: "Appointments & Walk-ins" },
  { icon: Users, label: "Customer CRM & Loyalty" },
  { icon: CreditCard, label: "Billing, Payments & GST" },
  { icon: BarChart3, label: "Reports & Business Insights" },
];

type FieldErrors = { email?: string; password?: string };

export function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: FieldErrors = {};
    if (!email.trim()) nextErrors.email = "Email address is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      nextErrors.email = "Enter a valid email address.";
    if (!password) nextErrors.password = "Password is required.";
    setErrors(nextErrors);
    setMessage("");
    if (Object.keys(nextErrors).length > 0) return;

    const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
    if (!baseUrl) {
      setMessage(
        "Sign-in service is not connected yet. Configure NEXT_PUBLIC_API_BASE_URL to enable authentication.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as
          | { message?: string }
          | null;
        throw new Error(body?.message || "Invalid email or password.");
      }
      router.push("/");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to sign in. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-primary-pale px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-40 size-[36rem] rounded-full bg-primary-soft/60 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 right-[-10rem] size-[42rem] rounded-full bg-primary-light/25 blur-3xl"
      />

      <div className="relative grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(380px,480px)]">
        <section className="hidden lg:block">
          <span className="inline-flex items-center gap-2 rounded-pill border border-primary/20 bg-surface/70 px-4 py-2 text-xs font-semibold text-primary">
            <Sparkles className="size-4" aria-hidden="true" />
            Salon Business Management SaaS
          </span>
          <h1 className="mt-8 text-[2.5rem] font-bold leading-[1.15] tracking-tight text-foreground">
            Run your salon smarter with{" "}
            <span className="text-primary">SalonDesk</span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-secondary">
            Manage appointments, customers, staff, billing, inventory and grow
            your salon business – all in one place.
          </p>
          <ul className="mt-8 space-y-4">
            {features.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-primary-soft text-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-foreground">
                  {label}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="w-full rounded-card bg-surface p-6 shadow-overlay sm:p-10">
          <div className="text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-control bg-primary text-white">
              <Scissors className="size-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-2xl font-bold tracking-tight text-foreground">
              Salon<span className="text-primary">Desk</span>
            </p>
            <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
              Salon Business Operating System
            </p>
          </div>

          <div className="mt-8 text-center">
            <h2 className="text-2xl font-bold text-foreground">Welcome back</h2>
            <p className="mt-1 text-sm text-secondary">
              Log in to your SalonDesk account
            </p>
          </div>

          {message && (
            <div
              role="alert"
              className="mt-5 rounded-control border border-error/30 bg-error-soft px-4 py-3 text-sm text-error"
            >
              {message}
            </div>
          )}

          <form className="mt-6 space-y-4" onSubmit={handleSubmit} noValidate>
            <div>
              <label
                htmlFor="email"
                className="text-sm font-semibold text-foreground"
              >
                Email address
              </label>
              <div className="relative mt-2">
                <Mail
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Enter your email"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "email-error" : undefined}
                  className={`h-12 w-full rounded-control border bg-surface pl-10 pr-3 text-sm text-foreground placeholder:text-muted focus:outline-none ${
                    errors.email
                      ? "border-error focus:border-error"
                      : "border-border focus:border-primary"
                  }`}
                />
              </div>
              {errors.email && (
                <p id="email-error" className="mt-1 text-xs text-error">
                  {errors.email}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="password"
                className="text-sm font-semibold text-foreground"
              >
                Password
              </label>
              <div className="relative mt-2">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={
                    errors.password ? "password-error" : undefined
                  }
                  className={`h-12 w-full rounded-control border bg-surface pl-10 pr-12 text-sm text-foreground placeholder:text-muted focus:outline-none ${
                    errors.password
                      ? "border-error focus:border-error"
                      : "border-border focus:border-primary"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-2 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-control text-muted hover:bg-primary-soft hover:text-primary"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p id="password-error" className="mt-1 text-xs text-error">
                  {errors.password}
                </p>
              )}
              <div className="mt-2 text-right">
                <Link
                  href="/reset-password"
                  className="text-sm font-semibold text-primary hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-control bg-primary text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              {submitting ? "Logging in…" : "Log in"}
              {!submitting && <ArrowRight className="size-4" />}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted">or</span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <button
            type="button"
            onClick={() =>
              setMessage(
                "Google sign-in requires backend OAuth configuration.",
              )
            }
            className="flex h-12 w-full items-center justify-center gap-3 rounded-control border border-border bg-surface text-sm font-semibold text-foreground hover:bg-background"
          >
            <GoogleGlyph />
            Continue with Google
          </button>

          <p className="mt-6 text-center text-sm text-secondary">
            New to SalonDesk?{" "}
            <Link
              href="/signup"
              className="font-semibold text-primary hover:underline"
            >
              Create an account
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.71-.06-1.4-.18-2.06H12v3.9h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.97-.9 6.62-2.41l-3.24-2.5c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.08v2.58A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.41 13.93a6 6 0 0 1 0-3.86V7.49H3.08a10 10 0 0 0 0 9.02l3.33-2.58Z"
      />
      <path
        fill="#EA4335"
        d="M12 6.04c1.47 0 2.79.51 3.83 1.5l2.87-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.92 5.49l3.33 2.58C7.2 7.8 9.4 6.04 12 6.04Z"
      />
    </svg>
  );
}
