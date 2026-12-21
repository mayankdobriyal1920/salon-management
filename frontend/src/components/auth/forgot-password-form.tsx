"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Mail } from "lucide-react";
import { AuthShell } from "./auth-shell";
import { forgotPassword } from "@/lib/auth-client";

type FieldErrors = { email?: string };

export function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: FieldErrors = {};
    if (!email.trim()) {
      nextErrors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "Enter a valid email address.";
    }
    setErrors(nextErrors);
    setMessage("");
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await forgotPassword(email);
      // The backend never reveals whether the email exists.
      setSent(true);
      // Advance to the code-entry screen once the request succeeds.
      router.push(`/reset-password?email=${encodeURIComponent(email.trim())}`);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to send reset code.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
    <AuthShell
      headlineBefore="Reset your"
      headlineAccent="password"
      body="Enter your email address and we’ll send a 6-digit reset code to your inbox."
      features={[]}
    >
      <h2>Forgot password</h2>
      <p className="auth-subtitle">We’ll send a code to your email address.</p>

      {sent && (
        <div className="auth-alert" role="status">
          Reset code sent. Check your inbox, then enter it on the next screen.
        </div>
      )}

      {!sent && (
        <>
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
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Enter your email"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "email-error" : undefined}
                />
              </div>
              {errors.email && (
                <p className="auth-error" id="email-error">{errors.email}</p>
              )}
            </label>

            <button
              className="auth-primary"
              type="submit"
              disabled={submitting}
            >
              {submitting ? "Sending code…" : "Send reset code"}
            </button>
          </form>

          <p className="auth-footer">
            Remembered your password?{" "}
            <Link href="/login">Sign in</Link>
          </p>
        </>
      )}
    </AuthShell>
    </>
  );
}
