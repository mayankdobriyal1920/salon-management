"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, ChevronDown, LogOut, Menu, Search } from "lucide-react";
import { clearSession, logout, type SessionUser } from "@/lib/auth-client";
import { useSubscriptionStore } from "@/store/subscriptionStore";
import { confirm } from "@/store/confirmStore";
import { ROLE_LABELS, toNavRole } from "@/lib/navigation";

interface TopbarProps {
  /** Logged-in user from GET /api/v1/auth/me. */
  user: SessionUser;
  onMenuClick: () => void;
}

/** "Amit Sharma" → "AS" for the avatar bubble. */
function initialsOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? "" : "";
  return (first + last).toUpperCase();
}

function Popover({
  trigger,
  children,
  align = "right",
  label,
}: {
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
  align?: "left" | "right";
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={label}
        className="flex items-center gap-2 rounded-control px-2 py-1.5 text-sm text-foreground hover:bg-primary-soft/60"
      >
        {trigger}
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute top-full z-dropdown mt-2 min-w-56 rounded-card border border-border bg-surface p-2 shadow-overlay ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function Topbar({ user, onMenuClick }: TopbarProps) {
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);
  // One salon per profile — the name comes from the API session, not storage.
  const salonName = user.salonName ?? "SalonDesk";
  const roleLabel = ROLE_LABELS[toNavRole(user.role)];

  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if (
        event.key === "/" &&
        !(event.target instanceof HTMLInputElement) &&
        !(event.target instanceof HTMLTextAreaElement)
      ) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener("keydown", focusSearch);
    return () => document.removeEventListener("keydown", focusSearch);
  }, []);

  // Confirm first via the global custom popup, then revoke the session
  // server-side and clear local state; the app shell redirects to /login once
  // the token is gone. Revocation is best-effort: the local session is
  // cleared even if the API call fails, so the user can always log out.
  async function handleLogout(close: () => void) {
    close();
    const confirmed = await confirm({
      title: "Log out?",
      message:
        "You will be signed out of SalonDesk. You will need your email and password to sign back in.",
      confirmLabel: "Log out",
    });
    if (!confirmed) return;
    try {
      await logout();
    } catch {
      /* best-effort revocation */
    }
    clearSession();
    useSubscriptionStore.getState().reset();
    router.replace("/login");
  }

  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b border-border-soft bg-surface px-3 md:px-5">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Open navigation"
        className="flex size-10 items-center justify-center rounded-control text-secondary hover:bg-primary-soft hover:text-primary md:hidden"
      >
        <Menu className="size-5" />
      </button>

      <span
        className="hidden min-w-0 truncate text-sm font-semibold text-foreground sm:block"
        title={salonName}
      >
        {salonName}
      </span>

      <form
        className="relative ml-auto hidden min-w-0 flex-1 justify-center md:flex lg:max-w-sm"
        onSubmit={(event) => {
          event.preventDefault();
          const value = searchRef.current?.value.trim();
          if (value) router.push(`/search?q=${encodeURIComponent(value)}`);
        }}
        role="search"
      >
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          ref={searchRef}
          type="search"
          aria-label="Search customer, appointment, service, invoice"
          placeholder="Search customer, appointment, service, invoice…"
          className="h-10 w-full rounded-control border border-border bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
        />
        <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-border px-1 text-[10px] text-muted lg:block">
          /
        </kbd>
      </form>

      <div className="ml-auto flex items-center gap-1 md:ml-0">
        <span className="hidden items-center gap-2 rounded-pill bg-success-soft px-3 py-1.5 text-xs font-semibold text-success xl:inline-flex">
          <span className="size-2 rounded-full bg-success" />
          Open
        </span>
        <button
          type="button"
          aria-label="Notifications, 1 unread"
          className="relative flex size-10 items-center justify-center rounded-control text-secondary hover:bg-primary-soft hover:text-primary"
        >
          <Bell className="size-5" />
          <span className="absolute right-2 top-2 flex size-4 items-center justify-center rounded-full bg-error text-[10px] font-bold text-white">
            1
          </span>
        </button>
        <Popover
          label="Account"
          trigger={
            <>
              <span className="flex size-9 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                {initialsOf(user.fullName)}
              </span>
              <span className="hidden min-w-0 text-left lg:block">
                <span className="block truncate text-sm font-semibold leading-tight text-foreground">
                  {user.fullName}
                </span>
                <span className="block truncate text-xs leading-tight text-muted">
                  {roleLabel}
                </span>
              </span>
              <ChevronDown className="hidden size-4 text-muted lg:block" />
            </>
          }
        >
          {(close) => (
            <>
              <div className="border-b border-border-soft px-2 pb-2">
                <p className="text-sm font-semibold text-foreground">
                  {user.fullName}
                </p>
                <p className="text-xs text-muted">{user.email}</p>
              </div>
              <Link
                href="/settings"
                role="menuitem"
                onClick={close}
                className="mt-1 block rounded-control px-2 py-2 text-sm text-secondary hover:bg-primary-soft hover:text-primary"
              >
                Settings
              </Link>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleLogout(close)}
                className="mt-1 flex w-full items-center gap-2 rounded-control px-2 py-2 text-sm font-semibold text-error hover:bg-error-soft"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Log out
              </button>
            </>
          )}
        </Popover>
      </div>
    </header>
  );
}
