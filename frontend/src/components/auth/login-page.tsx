"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { AuthShell } from "./auth-shell";
import { GoogleGlyph } from "./google-glyph";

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
    <AuthShell
      headlineBefore="Run your salon smarter with"
      headlineAccent="SalonDesk"
      body="Manage appointments, customers, staff, billing, inventory and grow your salon business – all in one place."
    >
      <h2>Welcome back</h2>
      <p className="auth-subtitle">Log in to your SalonDesk account</p>

      {message && (
        <div className="auth-alert" role="alert">
          {message}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <label className="auth-field">
          <span>Email address</span>
          <div className="auth-input-wrap">
            <Mail size={19} aria-hidden="true" />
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
            />
          </div>
          {errors.email && (
            <p className="auth-error" id="email-error">
              {errors.email}
            </p>
          )}
        </label>

        <label className="auth-field">
          <span>Password</span>
          <div className="auth-input-wrap">
            <Lock size={19} aria-hidden="true" />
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
          {errors.password && (
            <p className="auth-error" id="password-error">
              {errors.password}
            </p>
          )}
        </label>

        <div className="auth-forgot">
          <Link href="/reset-password">Forgot password?</Link>
        </div>

        <button className="auth-primary" type="submit" disabled={submitting}>
          {submitting ? "Logging in…" : "Log in →"}
        </button>
      </form>

      <div className="auth-separator">or</div>

      <button
        className="auth-google"
        type="button"
        onClick={() => setMessage("Google sign-in requires backend OAuth configuration.")}
      >
        <GoogleGlyph />
        Continue with Google
      </button>

      <p className="auth-footer">
        New to SalonDesk? <Link href="/signup">Create an account</Link>
      </p>
    </AuthShell>
  );
}
