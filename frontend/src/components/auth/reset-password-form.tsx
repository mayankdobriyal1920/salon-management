"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Eye, EyeOff, Lock, Mail, MailCheck } from "lucide-react";
import { AuthShell } from "./auth-shell";
import { ApiRequestError, resetPassword, saveSession } from "@/lib/auth-client";
// Reuses the shared 6-digit code input styles (.otp-digits / .otp-digit).
import "../../styles/otp-modal.css";

type FieldErrors = {
  email?: string;
  otp?: string;
  newPassword?: string;
};

const RESEND_SECONDS = 60;
const emptyDigits = () => ["", "", "", "", "", ""];

export function ResetPasswordPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState(() => searchParams.get("email") ?? "");
  const [digits, setDigits] = useState<string[]>(emptyDigits());
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [countdown, setCountdown] = useState(RESEND_SECONDS);
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

  const code = digits.join("");

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown((current) => (current > 0 ? current - 1 : 0));
    }, 1000);
    inputs.current[0]?.focus();
    return () => window.clearInterval(timer);
  }, []);

  function setDigit(index: number, value: string) {
    const digit = value.replace(/\D/g, "").slice(-1);
    setDigits((current) => {
      const next = [...current];
      next[index] = digit;
      return next;
    });
    setErrors((prev) => ({ ...prev, otp: undefined }));
    if (digit && index < 5) inputs.current[index + 1]?.focus();
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      inputs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < 5) {
      inputs.current[index + 1]?.focus();
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: FieldErrors = {};
    if (!email.trim()) nextErrors.email = "Email address is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      nextErrors.email = "Enter a valid email address.";
    if (code.length !== 6) nextErrors.otp = "Enter all 6 digits of the code.";
    if (!newPassword) nextErrors.newPassword = "New password is required.";
    else if (newPassword.length < 8)
      nextErrors.newPassword = "Password must be at least 8 characters.";
    setErrors(nextErrors);
    setMessage("");
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const session = await resetPassword(email, code, newPassword);
      saveSession(session);
      setResetDone(true);
      router.push("/dashboard");
    } catch (cause) {
      let msg = "Unable to reset your password. Try again.";
      if (cause instanceof ApiRequestError) {
        const body = cause.body as
          | { message?: string; error?: { message?: string } }
          | null;
        msg = body?.message ?? body?.error?.message ?? cause.message;
      } else if (cause instanceof Error) {
        msg = cause.message;
      }
      setMessage(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <AuthShell
        headlineBefore="Set a new"
        headlineAccent="password"
        body="Enter the 6-digit code sent to your email and choose a new password."
        features={[]}
      >
        <h2>Reset password</h2>
        <p className="auth-subtitle">
          Enter your reset code and choose a new password.
        </p>

        {resetDone && (
          <div className="auth-alert" role="status">
            <MailCheck size={20} aria-hidden="true" />
            Password reset successfully. Signing you in…
          </div>
        )}

        {!resetDone && (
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
                  <p className="auth-error" id="email-error">
                    {errors.email}
                  </p>
                )}
              </label>

              <div className="auth-field">
                <span>Reset code</span>
                <div className="otp-digits">
                  {digits.map((digit, index) => (
                    <input
                      key={`reset-digit-${index}`}
                      ref={(element) => {
                        inputs.current[index] = element;
                      }}
                      className="otp-digit"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={1}
                      value={digit}
                      aria-label={`Digit ${index + 1}`}
                      aria-invalid={Boolean(errors.otp)}
                      onChange={(event) => setDigit(index, event.target.value)}
                      onKeyDown={(event) => handleKeyDown(index, event)}
                      onFocus={(event) => event.target.select()}
                    />
                  ))}
                </div>
                {errors.otp && <p className="auth-error">{errors.otp}</p>}
              </div>

              <label className="auth-field">
                <span>New password</span>
                <div className="auth-input-wrap">
                  <Lock size={19} aria-hidden="true" />
                  <input
                    id="newPassword"
                    name="newPassword"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    placeholder="Create a new password (min 8 characters)"
                    aria-invalid={Boolean(errors.newPassword)}
                    aria-describedby={
                      errors.newPassword ? "new-password-error" : undefined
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
                {errors.newPassword && (
                  <p className="auth-error" id="new-password-error">
                    {errors.newPassword}
                  </p>
                )}
              </label>

              <button
                className="auth-primary"
                type="submit"
                disabled={submitting}
              >
                {submitting ? "Resetting…" : "Reset password"}
              </button>
            </form>

            <p className="auth-footer">
              Didn&apos;t receive a code?{" "}
              {countdown > 0 ? (
                <span>
                  Request again in <strong>{countdown}s</strong>
                </span>
              ) : (
                <Link href="/forgot-password">Request again</Link>
              )}
            </p>
            <p className="auth-footer">
              Remembered your password? <Link href="/login">Sign in</Link>
            </p>
          </>
        )}
      </AuthShell>
    </>
  );
}
