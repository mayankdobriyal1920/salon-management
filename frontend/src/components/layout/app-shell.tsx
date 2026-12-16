"use client";

import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { NAV_BY_ROLE, type Role } from "@/lib/navigation";
import { MobileNav } from "./mobile-nav";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const [role, setRole] = useState<Role>("owner");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Auth/onboarding/dashboard screens use the root layout only — no shared
  // sidebar, top bar or bottom nav. The dashboard renders its own shell.
  const isAuthRoute =
    ["/login", "/signup", "/reset-password", "/dashboard"].includes(pathname) ||
    pathname.startsWith("/onboarding");
  if (isAuthRoute) return <>{children}</>;

  const items = NAV_BY_ROLE[role];

  return (
    <div className="flex h-dvh min-w-0 overflow-hidden bg-background">
      <div className="hidden md:flex">
        <Sidebar
          role={role}
          pathname={pathname}
          items={items}
          collapsed={collapsed}
          onToggleCollapsed={() => setCollapsed((value) => !value)}
        />
      </div>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-overlay flex md:hidden">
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
              onToggleCollapsed={() => setMobileNavOpen(false)}
              onNavigate={() => setMobileNavOpen(false)}
            />
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              className="absolute -right-12 top-4 flex size-10 items-center justify-center rounded-full bg-surface text-foreground shadow-overlay"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          role={role}
          onRoleChange={setRole}
          onMenuClick={() => setMobileNavOpen(true)}
        />
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-5 pb-24 md:px-6 md:pb-6">
          {children}
        </main>
      </div>

      <MobileNav role={role} pathname={pathname} />
    </div>
  );
}
