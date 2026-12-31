// Small client-side helper for the JWT returned by the SalonStudio API.
// The session itself lives in the Zustand auth store (persisted to
// localStorage); these functions are thin wrappers kept for callers that
// predate the store and for non-reactive reads.

import { getAuthUser, getAuthToken, useAuthStore } from "@/store/authStore";

export type SessionUser = {
  id: string;
  salonId: string;
  salonName?: string;
  salonLogoUrl?: string;
  salonAddress?: string;
  fullName: string;
  email: string;
  role: string;
  emailVerified?: boolean;
};

export type AuthResponse = {
  token: string;
  tokenType: "Bearer";
  expiresIn: string;
  user: SessionUser;
};

/** Response of GET /api/v1/auth/me. */
export type MeResponse = {
  user: SessionUser;
  onboardingComplete?: boolean;
};

export function saveSession(session: AuthResponse): void {
  useAuthStore.getState().setSession(session);
}

export function getToken(): string | null {
  return getAuthToken();
}

export function getStoredUser(): SessionUser | null {
  return getAuthUser();
}

export function clearSession(): void {
  useAuthStore.getState().clearSession();
}

/** Revokes the current access token server-side (POST /api/v1/auth/logout).
 *  Best-effort: callers must clear the local session even if this fails. */
export function logout(): Promise<{ message: string }> {
  return apiFetch<{ message: string }>("/api/v1/auth/logout", {
    method: "POST",
  });
}

/** Read an error message from either the typed API error shape or a plain one. */
export function getErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback;
  const body = payload as {
    message?: unknown;
    error?: { message?: unknown };
  };
  const message = body.message ?? body.error?.message;
  return typeof message === "string" && message ? message : fallback;
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown = null,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export type VerificationResponse = {
  verificationToken: string;
  email: string;
  expiresIn: number;
  message: string;
};

async function request<T>(
  path: string,
  options: RequestInit,
  token?: string | null,
): Promise<T> {
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!baseUrl) {
    throw new ApiRequestError("API is not configured yet.", 0);
  }

  const headers = new Headers(options.headers);
  // FormData (file uploads) must keep the browser-generated multipart
  // boundary; only JSON bodies get an explicit content type.
  if (!(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);

  // Always bypass the browser HTTP cache for API calls: cached (304) bodies
  // went stale after logout/login and blanked out data-driven pages.
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    cache: "no-store",
    headers,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && token) clearSession();
    throw new ApiRequestError(
      getErrorMessage(body, "Unable to complete the request."),
      response.status,
      body,
    );
  }
  return body as T;
}

/** Authenticated JSON request against NEXT_PUBLIC_API_BASE_URL. */
export function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  return request<T>(path, options, getToken());
}

/** Public JSON request (used before the user has an access token). */
export function publicFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  return request<T>(path, options);
}

export function verifyOtpCode(
  verificationToken: string,
  otp: string,
  role: "owner" | "customer" = "owner",
): Promise<AuthResponse> {
  return publicFetch<AuthResponse>("/api/v1/auth/verify-otp", {
    method: "POST",
    body: JSON.stringify({ verificationToken, otp, role }),
  });
}

export function resendOtpCode(
  verificationToken: string,
  role: "owner" | "customer" = "owner",
): Promise<{ message: string; expiresIn: number }> {
  return publicFetch<{ message: string; expiresIn: number }>(
    "/api/v1/auth/resend-otp",
    { method: "POST", body: JSON.stringify({ verificationToken, role }) },
  );
}

export type ForgotPasswordResponse = {
  message: string;
  email: string;
};

export type ResetPasswordRequest = {
  email: string;
  otp: string;
  newPassword: string;
};

export function forgotPassword(
  email: string,
): Promise<ForgotPasswordResponse> {
  return publicFetch<ForgotPasswordResponse>("/api/v1/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email: email.trim() }),
  });
}

export function resetPassword(
  email: string,
  otp: string,
  newPassword: string,
): Promise<AuthResponse> {
  return publicFetch<AuthResponse>("/api/v1/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ email, otp, newPassword }),
  });
}
