"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { NAV_BY_ROLE, toNavRole } from "@/lib/navigation";
import {
  ApiRequestError,
  apiFetch,
  getToken,
  type MeResponse,
  type SessionUser,
} from "@/lib/auth-client";
import type { CurrentSubscription } from "@/lib/subscriptions";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // Logged-in user from GET /api/v1/auth/me — drives the header profile and,
  // via its role, the sidebar navigation set.
  const [me, setMe] = useState<SessionUser | null>(null);
  // Access gate for app pages: the salon must hold an active subscription
  // (even the free plan has to be chosen on /subscription) before any
  // dashboard/app screen is rendered. The same response feeds the sidebar's
  // plan card, so no extra API call is needed there.
  const [subscriptionOk, setSubscriptionOk] = useState(false);
  const [subscription, setSubscription] = useState<CurrentSubscription | null>(
    null
  );

  // Auth/onboarding/subscription screens use the root layout only — no shared
  // sidebar or top bar. Every other page (dashboard, appointments, …) shares
  // this one shell so the left sidebar and header are identical everywhere.
  const isFullscreenRoute =
    ["/login", "/signup", "/reset-password", "/terms", "/privacy"].includes(
      pathname
    ) ||
    pathname.startsWith("/onboarding") ||
    pathname.startsWith("/subscription");

  useEffect(() => {
    if (isFullscreenRoute) return;

    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }

    let active = true;
    void (async () => {
      try {
        const [meResponse, subResponse] = await Promise.all([
          apiFetch<MeResponse>("/api/v1/auth/me"),
          apiFetch<{ subscription: CurrentSubscription | null }>(
            "/api/v1/subscriptions/current",
          ),
        ]);
        if (!active) return;
        setMe(meResponse.user);
        if (subResponse.subscription) {
          setSubscription(subResponse.subscription);
          setSubscriptionOk(true);
        } else {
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
  }, [pathname, isFullscreenRoute, router]);

  if (isFullscreenRoute) return <>{children}</>;
  if (!subscriptionOk || !me) {
    // Profile/subscription not confirmed yet — never flash app content.
    return (
      <div
        className="flex h-dvh items-center justify-center bg-background"
        role="status"
      >
        <span className="text-sm text-muted">Checking your plan…</span>
      </div>
    );
  }

  // Sidebar nav + header labels follow the role the API reports for this user.
  const role = toNavRole(me.role);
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
        <div className="fixed inset-0 z-tooltip flex md:hidden">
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
              className="absolute -right-12 top-4 z-tooltip flex size-10 items-center justify-center rounded-full bg-surface text-foreground shadow-overlay"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar user={me} onMenuClick={() => setMobileNavOpen(true)} />
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-5 md:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
