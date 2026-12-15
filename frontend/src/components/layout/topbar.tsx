"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, CalendarDays, ChevronDown, CircleHelp, Menu, Search } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { ROLE_LABELS, type Role } from "@/lib/navigation";

interface TopbarProps {
  role: Role;
  onRoleChange: (role: Role) => void;
  onMenuClick: () => void;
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

export function Topbar({ role, onRoleChange, onMenuClick }: TopbarProps) {
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);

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

      <Popover
        label="Select salon and branch"
        align="left"
        trigger={
          <>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full">
              <Logo width={36} height={36} />
            </span>
            <span className="hidden min-w-0 text-left sm:block">
              <span className="block truncate text-sm font-semibold leading-tight text-foreground">
                Elite Unisex Salon
              </span>
              <span className="block truncate text-xs leading-tight text-muted">
                Main Branch, Pune
              </span>
            </span>
            <img
              src="/dashboard/dashboard-1.png"
              alt="Elite Unisex Salon"
              className="hidden size-10 shrink-0 rounded-lg object-cover sm:block"
            />
            <ChevronDown className="size-4 shrink-0 text-muted" />
          </>
        }
      >
        {(close) => (
          <>
            <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
              Branches
            </p>
            {["Main Branch, Pune", "Kothrud Branch, Pune"].map((branch) => (
              <button
                key={branch}
                type="button"
                role="menuitem"
                onClick={close}
                className="flex w-full items-center gap-2 rounded-control px-2 py-2 text-left text-sm text-foreground hover:bg-primary-soft"
              >
                <span className="size-2 rounded-full bg-success" />
                {branch}
              </button>
            ))}
          </>
        )}
      </Popover>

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
          className="hidden h-10 items-center gap-2 rounded-control px-2 text-sm text-secondary hover:bg-primary-soft hover:text-primary sm:flex"
          aria-label="Choose date: Tue, 15 Dec 2026"
        >
          <CalendarDays className="size-4" />
          <span className="hidden lg:inline">Tue, 15 Dec 2026</span>
          <ChevronDown className="size-4" />
        </button>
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
        <button
          type="button"
          aria-label="Help"
          title="Help"
          className="hidden size-10 items-center justify-center rounded-control text-secondary hover:bg-primary-soft hover:text-primary sm:flex"
        >
          <CircleHelp className="size-5" />
        </button>

        <Popover
          label="Account and role preview"
          trigger={
            <>
              <span className="flex size-9 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                AS
              </span>
              <span className="hidden min-w-0 text-left lg:block">
                <span className="block truncate text-sm font-semibold leading-tight text-foreground">
                  Amit Sharma
                </span>
                <span className="block truncate text-xs leading-tight text-muted">
                  {ROLE_LABELS[role]}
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
                  Amit Sharma
                </p>
                <p className="text-xs text-muted">amit.sharma@salondesk.in</p>
              </div>
              <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                Preview role (demo)
              </p>
              {(Object.keys(ROLE_LABELS) as Role[]).map((item) => (
                <button
                  key={item}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onRoleChange(item);
                    close();
                  }}
                  className={`flex w-full items-center justify-between rounded-control px-2 py-2 text-left text-sm hover:bg-primary-soft ${
                    item === role
                      ? "font-semibold text-primary"
                      : "text-foreground"
                  }`}
                >
                  {ROLE_LABELS[item]}
                  {item === role && <span aria-hidden="true">✓</span>}
                </button>
              ))}
              <Link
                href="/settings"
                role="menuitem"
                onClick={close}
                className="mt-1 block rounded-control px-2 py-2 text-sm text-secondary hover:bg-primary-soft hover:text-primary"
              >
                Settings
              </Link>
            </>
          )}
        </Popover>
      </div>
    </header>
  );
}
