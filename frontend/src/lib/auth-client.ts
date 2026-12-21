// Small client-side helper for the JWT returned by the SalonDesk API.
// Storage is browser-only; all callers are Client Components.

const TOKEN_KEY = "salondesk.token";
const USER_KEY = "salondesk.user";

export type SessionUser = {
  id: string;
  salonId: string;
  salonName?: string;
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
};

export function saveSession(session: AuthResponse): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY, session.token);
  window.localStorage.setItem(USER_KEY, JSON.stringify(session.user));
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): SessionUser | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SessionUser;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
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

  const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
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
): Promise<AuthResponse> {
  return publicFetch<AuthResponse>("/api/v1/auth/verify-otp", {
    method: "POST",
    body: JSON.stringify({ verificationToken, otp }),
  });
}

export function resendOtpCode(
  verificationToken: string,
): Promise<{ message: string; expiresIn: number }> {
  return publicFetch<{ message: string; expiresIn: number }>(
    "/api/v1/auth/resend-otp",
    { method: "POST", body: JSON.stringify({ verificationToken }) },
  );
}
