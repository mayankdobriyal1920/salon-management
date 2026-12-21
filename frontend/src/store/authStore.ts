// Client-side auth session store (Zustand + localStorage persistence).
//
// Holds the JWT and the logged-in user for the whole app. Components use the
// `useAuthStore` hook reactively; non-React code (apiFetch, route guards)
// reads via `useAuthStore.getState()` or the exported helpers.
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { AuthResponse, SessionUser } from "@/lib/auth-client";

const STORAGE_KEY = "salondesk.auth.v1";
// Legacy keys from the pre-Zustand session handling — read once so existing
// logins survive the migration, then removed on the next write.
const LEGACY_TOKEN_KEY = "salondesk.token";
const LEGACY_USER_KEY = "salondesk.user";

/**
 * Read the persisted session SYNCHRONOUSLY at module evaluation.
 *
 * This is required, not an optimisation: zustand's `persist` rehydrates
 * asynchronously (microtask), but React hydration renders
 * `useSyncExternalStore` with `getInitialState()` as the server snapshot.
 * If the initial state lacked the token, the app shell would see
 * `token === null` on a fresh page load and bounce to /login before
 * rehydration landed. Seeding the initial state here makes hydration — and
 * every first effect run — see the real session immediately. Persist still
 * owns all writes; its rehydration then applies the same values (a no-op).
 */
function readPersistedSession(): {
  token: string | null;
  user: SessionUser | null;
} {
  if (typeof window === "undefined") return { token: null, user: null };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        state?: { token?: string | null; user?: SessionUser | null };
      };
      return {
        token: parsed.state?.token ?? null,
        user: parsed.state?.user ?? null,
      };
    }
    // Fall back to the pre-Zustand keys (one-time migration).
    const token = window.localStorage.getItem(LEGACY_TOKEN_KEY);
    const rawUser = window.localStorage.getItem(LEGACY_USER_KEY);
    return {
      token,
      user: rawUser ? (JSON.parse(rawUser) as SessionUser) : null,
    };
  } catch {
    return { token: null, user: null };
  }
}

function clearLegacyKeys() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LEGACY_TOKEN_KEY);
    window.localStorage.removeItem(LEGACY_USER_KEY);
  } catch {
    /* storage unavailable */
  }
}

const initialSession = readPersistedSession();

type AuthState = {
  token: string | null;
  user: SessionUser | null;
  /** Store a fresh login/verification response. */
  setSession: (session: AuthResponse) => void;
  /** Replace the user object (e.g. after GET /auth/me refresh). */
  setUser: (user: SessionUser) => void;
  /** Drop the session (logout or 401 from the API). */
  clearSession: () => void;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: initialSession.token,
      user: initialSession.user,
      setSession: (session) => {
        clearLegacyKeys();
        set({ token: session.token, user: session.user });
      },
      setUser: (user) => set({ user }),
      clearSession: () => {
        clearLegacyKeys();
        set({ token: null, user: null });
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      // Only the session is persisted — actions never touch storage.
      partialize: (state) => ({ token: state.token, user: state.user }),
    }
  )
);

/** Non-reactive reads for code outside components. */
export function getAuthToken(): string | null {
  return useAuthStore.getState().token;
}

export function getAuthUser(): SessionUser | null {
  return useAuthStore.getState().user;
}