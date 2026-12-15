"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import {
  getMobileNav,
  isExactActive,
  NAV_BY_ROLE,
  type Role,
} from "@/lib/navigation";

export function MobileNav({
  role,
  pathname,
}: {
  role: Role;
  pathname: string;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const items = getMobileNav(role);
  const allItems = NAV_BY_ROLE[role];

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-sticky flex h-16 items-stretch border-t border-border bg-surface md:hidden"
        aria-label="Primary navigation"
      >
        {items.map((item) => {
          const active = isExactActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium ${
                active ? "text-primary" : "text-muted"
              }`}
            >
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span className="w-full truncate text-center">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label="More navigation"
          aria-expanded={moreOpen}
          className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium text-muted"
        >
          <Menu className="size-5" aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-overlay flex flex-col bg-surface md:hidden">
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-border-soft px-4">
            <div className="flex items-center gap-2">
              <Logo width={24} height={24} />
              <p className="text-base font-semibold text-foreground">SalonDesk</p>
            </div>
            <button
              type="button"
              onClick={() => setMoreOpen(false)}
              aria-label="Close navigation"
              className="flex size-10 items-center justify-center rounded-control text-secondary hover:bg-primary-soft"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            <div className="grid grid-cols-2 gap-2">
              {allItems.map((item) => {
                const Icon = item.icon;
                const active = isExactActive(pathname, item.href);
                return (
                  <div key={item.href} className="min-w-0">
                    <Link
                      href={item.href}
                      onClick={() => setMoreOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex h-12 items-center gap-2 rounded-control border px-3 text-sm ${
                        active
                          ? "border-primary bg-primary-soft font-semibold text-primary"
                          : "border-border text-foreground"
                      }`}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 truncate">{item.label}</span>
                    </Link>
                    {item.children && (
                      <div className="mt-1 space-y-1 pl-3">
                        {item.children.map((child) => (
                          <Link
                            key={child.href}
                            href={child.href}
                            onClick={() => setMoreOpen(false)}
                            className="block truncate py-1 text-xs text-muted"
                          >
                            {child.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
