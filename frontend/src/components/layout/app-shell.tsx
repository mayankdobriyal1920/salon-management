"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { NAV_BY_ROLE, toNavRole } from "@/lib/navigation";
import {
  ApiRequestError,
  apiFetch,
  type MeResponse,
} from "@/lib/auth-client";
import { useAuthStore } from "@/store/authStore";
import { useSubscriptionStore } from "@/store/subscriptionStore";
import { Logo } from "@/components/ui/logo";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import "../../styles/app-shell.css";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Client-side state lives in the Zustand stores (src/store):
  // - authStore: JWT + logged-in user (persisted; refreshed from
  //   GET /api/v1/auth/me below so role/name changes land everywhere)
  // - subscriptionStore: the salon's active plan (never persisted — a stale
  //   plan must not gate the app). "ready" is the access gate for app pages.
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const subscription = useSubscriptionStore((state) => state.subscription);
  const subscriptionStatus = useSubscriptionStore((state) => state.status);
  const fetchSubscription = useSubscriptionStore((state) => state.fetchCurrent);

  // Auth/onboarding/subscription screens use the root layout only — no shared
  // sidebar or top bar. Every other page (dashboard, appointments, …) shares
  // this one shell so the left sidebar and header are identical everywhere.
  const isFullscreenRoute =
    [
      "/",
      "/features",
      "/pricing",
      "/login",
      "/signup",
      "/forgot-password",
      "/reset-password",
      "/terms",
      "/privacy",
    ].includes(pathname) ||
    pathname.startsWith("/onboarding") ||
    pathname.startsWith("/subscription");

  useEffect(() => {
    if (isFullscreenRoute) return;

    if (!token) {
      router.replace("/login");
      return;
    }

    let active = true;
    void (async () => {
      try {
        const [meResponse] = await Promise.all([
          apiFetch<MeResponse>("/api/v1/auth/me"),
          fetchSubscription(),
        ]);
        if (!active) return;
        setUser(meResponse.user);
        // A salon must finish onboarding before reaching the dashboard,
        // subscription or any other app route.
        if (!meResponse.onboardingComplete) {
          router.replace("/onboarding");
          return;
        }
        if (!useSubscriptionStore.getState().subscription) {
          router.replace("/subscription");
        }
      } catch (cause) {
        if (!active) return;
        if (cause instanceof ApiRequestError && cause.status === 401) {
          router.replace("/login");
          return;
        }
        // Fail closed: without a confirmed active plan the salon stays out
        // until the check succeeds (the /subscription page retries).
        router.replace("/subscription");
      }
    })();

    return () => {
      active = false;
    };
  }, [pathname, isFullscreenRoute, router, token, setUser, fetchSubscription]);

  if (isFullscreenRoute) return <>{children}</>;
  if (subscriptionStatus !== "ready" || !user) {
    // Profile/subscription not confirmed yet — never flash app content.
    // The official logo spins (with a soft pulsing halo) while the check
    // runs; the text stays screen-reader-only.
    return (
      <div
        className="flex h-dvh items-center justify-center bg-background"
        role="status"
        aria-label="Checking your plan"
      >
        <div className="relative flex size-28 items-center justify-center">
          <div
            className="absolute inset-0 animate-pulse rounded-full bg-primary/10"
            aria-hidden="true"
          />
          <div
            className="absolute inset-3 rounded-full border border-primary/15"
            aria-hidden="true"
          />
          <Logo width={72} height={72} className="app-boot-mark" />
        </div>
        <span className="sr-only">Checking your plan…</span>
      </div>
    );
  }

  // Sidebar nav + header labels follow the role the API reports for this user.
  const role = toNavRole(user.role);
  const items = NAV_BY_ROLE[role];

  return (
    <div className="flex h-dvh min-w-0 overflow-hidden bg-background">
      <div className="hidden md:flex">
        <Sidebar
          role={role}
          pathname={pathname}
          items={items}
          collapsed={collapsed}
          subscription={subscription}
          onToggleCollapsed={() => setCollapsed((value) => !value)}
        />
      </div>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-[1300] flex md:hidden">
          <div
            className="absolute inset-0 bg-surface-overlay"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <div className="relative flex h-full">
            <Sidebar
              role={role}
              pathname={pathname}
              items={items}
              collapsed={false}
              subscription={subscription}
              onToggleCollapsed={() => setMobileNavOpen(false)}
              onNavigate={() => setMobileNavOpen(false)}
            />
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              className="absolute -right-12 top-4 z-[1] flex size-10 items-center justify-center rounded-full bg-surface text-foreground shadow-overlay"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar user={user} onMenuClick={() => setMobileNavOpen(true)} />
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto px-2.5 py-3 sm:px-4 sm:py-5 md:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
