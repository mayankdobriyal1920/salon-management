"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { MailCheck, RefreshCw, ShieldCheck } from "lucide-react";
import {
  ApiRequestError,
  resendOtpCode,
  verifyOtpCode,
  type AuthResponse,
} from "@/lib/auth-client";
import "../../styles/otp-modal.css";

type OtpModalProps = {
  email: string;
  verificationToken: string;
  onVerified: (session: AuthResponse) => void;
  onClose: () => void;
  backLabel?: string;
};

const RESEND_SECONDS = 60;
const emptyDigits = () => ["", "", "", "", "", ""];

export function OtpModal({
  email,
  verificationToken,
  onVerified,
  onClose,
  backLabel = "← Back",
}: OtpModalProps) {
  const [digits, setDigits] = useState<string[]>(emptyDigits);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [countdown, setCountdown] = useState(RESEND_SECONDS);
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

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
    setError("");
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

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = digits.join("");
    if (code.length !== 6) {
      setError("Enter all 6 digits of the code.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const session = await verifyOtpCode(verificationToken, code);
      onVerified(session);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to verify the code.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    if (countdown > 0 || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await resendOtpCode(verificationToken);
      setNotice(result.message);
      setDigits(emptyDigits());
      setCountdown(RESEND_SECONDS);
      inputs.current[0]?.focus();
    } catch (cause) {
      if (cause instanceof ApiRequestError) {
        setError(cause.message);
        if (cause.status === 429) setCountdown(RESEND_SECONDS);
      } else {
        setError("Unable to resend the code. Try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="otp-overlay"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div
        className="otp-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="otp-title"
        aria-describedby="otp-description"
      >
        <span className="otp-icon">
          <MailCheck size={30} aria-hidden="true" />
        </span>
        <h2 id="otp-title">Verify your email</h2>
        <p className="otp-subtitle" id="otp-description">
          We sent a 6-digit code to <strong>{email}</strong>. Enter it below to
          finish setting up your account.
        </p>

        <form onSubmit={handleVerify} noValidate>
          <div className="otp-digits">
            {digits.map((digit, index) => (
              <input
                key={`otp-digit-${index}`}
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
                onChange={(event) => setDigit(index, event.target.value)}
                onKeyDown={(event) => handleKeyDown(index, event)}
                onFocus={(event) => event.target.select()}
              />
            ))}
          </div>

          {error && (
            <p className="otp-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="otp-notice" role="status">
              {notice}
            </p>
          )}

          <button className="otp-primary" type="submit" disabled={busy}>
            <ShieldCheck size={19} aria-hidden="true" />
            {busy ? "Verifying…" : "Verify & Continue →"}
          </button>
        </form>

        <div className="otp-resend">
          {countdown > 0 ? (
            <span>
              Resend available in <strong>{countdown}s</strong>
            </span>
          ) : (
            <button type="button" onClick={handleResend} disabled={busy}>
              <RefreshCw size={15} aria-hidden="true" /> Resend code
            </button>
          )}
        </div>

        <button className="otp-close" type="button" onClick={onClose}>
          {backLabel}
        </button>
      </div>
    </div>
  );
}
