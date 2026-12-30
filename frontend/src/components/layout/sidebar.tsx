"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { Logo } from "@/components/ui/logo";
import {
  isBranchActive,
  isExactActive,
  type NavItem,
  type Role,
} from "@/lib/navigation";
import {
  formatValidUntil,
  type CurrentSubscription,
} from "@/lib/subscriptions";

interface SidebarProps {
  role: Role;
  pathname: string;
  collapsed: boolean;
  subscription: CurrentSubscription | null;
  onToggleCollapsed: () => void;
  onNavigate?: () => void;
}

function NavRow({
  item,
  pathname,
  collapsed,
  nested,
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
  collapsed: boolean;
  nested?: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const active = isExactActive(pathname, item.href);
  const inBranch = isBranchActive(pathname, item.href);

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      aria-current={active ? "page" : undefined}
      className={`group flex h-10 items-center gap-3 rounded-control px-3 text-sm transition-colors ${
        collapsed ? "justify-center px-0" : ""
      } ${
        active
          ? "bg-primary-soft font-semibold text-primary"
          : inBranch
            ? "text-primary"
            : "text-secondary hover:bg-primary-soft/60 hover:text-primary"
      } ${nested ? "pl-5" : ""}`}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {item.statusDot && (
            <span
              className="size-2 shrink-0 rounded-full bg-success"
              aria-label="Live"
              title="Live"
            />
          )}
          {item.release && (
            <span className="shrink-0 rounded-pill bg-primary-soft px-1.5 py-0.5 text-[10px] font-semibold text-primary">
              {item.release}
            </span>
          )}
        </>
      )}
    </Link>
  );
}

export function Sidebar({
  role,
  pathname,
  collapsed,
  subscription,
  onToggleCollapsed,
  onNavigate,
  items,
}: SidebarProps & { items: NavItem[] }) {
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());

  useEffect(() => {
    const activeGroups = items
      .filter((item) => item.children && isBranchActive(pathname, item.href))
      .map((item) => item.label);
    if (activeGroups.length > 0) {
      setOpenGroups((current) => {
        const next = new Set(current);
        activeGroups.forEach((label) => next.add(label));
        return next;
      });
    }
  }, [items, pathname]);

  return (
    <aside
      className={`flex h-full shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200 z-20 ${
        collapsed ? "w-16" : "w-60"
      }`}
      aria-label="Main navigation"
    >
      <div
        className={`flex h-16 shrink-0 items-center border-b border-border-soft ${
          collapsed ? "justify-center px-2" : "gap-3 px-4"
        }`}
      >
        <span className="flex size-12 shrink-0 items-center justify-center">
          <Logo width={48} height={48} />
        </span>
        {!collapsed && (
          <span className="min-w-0">
            <span className="block truncate text-base font-bold tracking-tight text-foreground">
              SalonStudio
            </span>
            <span className="block truncate text-[10px] font-medium uppercase tracking-wide text-muted">
              Salon Business Operating System
            </span>
          </span>
        )}
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {!collapsed && (
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
            Main Menu
          </p>
        )}
        {items.map((item) => {
          const groupOpen = openGroups.has(item.label);
          const groupActive = isBranchActive(pathname, item.href);

          if (item.children) {
            return (
              <div key={item.label}>
                <button
                  type="button"
                  onClick={() => {
                    if (collapsed) {
                      onNavigate?.();
                      return;
                    }
                    setOpenGroups((current) => {
                      const next = new Set(current);
                      if (next.has(item.label)) next.delete(item.label);
                      else next.add(item.label);
                      return next;
                    });
                  }}
                  aria-expanded={collapsed ? undefined : groupOpen}
                  aria-controls={`nav-group-${item.label.replace(/\W+/g, "-")}`}
                  title={collapsed ? item.label : undefined}
                  className={`flex h-10 w-full items-center gap-3 rounded-control px-3 text-sm transition-colors ${
                    collapsed ? "justify-center px-0" : ""
                  } ${
                    groupActive
                      ? "text-primary"
                      : "text-secondary hover:bg-primary-soft/60 hover:text-primary"
                  }`}
                >
                  <item.icon className="size-5 shrink-0" aria-hidden="true" />
                  {!collapsed && (
                    <>
                      <span className="min-w-0 flex-1 text-left font-medium">
                        {item.label}
                      </span>
                      {groupOpen ? (
                        <ChevronDown className="size-4 shrink-0" />
                      ) : (
                        <ChevronRight className="size-4 shrink-0" />
                      )}
                    </>
                  )}
                </button>
                {!collapsed && groupOpen && (
                  <div
                    id={`nav-group-${item.label.replace(/\W+/g, "-")}`}
                    className="mt-1 space-y-1"
                  >
                    {item.children.map((child) => (
                      <NavRow
                        key={child.href}
                        item={child}
                        pathname={pathname}
                        collapsed={collapsed}
                        nested
                        onNavigate={onNavigate}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          }

          return (
            <NavRow
              key={item.href}
              item={item}
              pathname={pathname}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-border-soft p-3">
        {collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapsed}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="flex size-10 w-full items-center justify-center rounded-control text-secondary hover:bg-primary-soft hover:text-primary"
          >
            <PanelLeftOpen className="size-5" />
          </button>
        ) : (
          <div className="rounded-card bg-primary-soft p-3">
            <div className="flex items-center gap-2">
              <CrownIcon />
              <p className="min-w-0 truncate text-sm font-semibold text-primary">
                {subscription ? `${subscription.plan.name} Plan` : "No active plan"}
              </p>
            </div>
            <p className="mt-1 text-xs text-muted">
              {subscription
                ? `Valid till ${formatValidUntil(subscription.expiresAt)}`
                : "Choose a plan to continue"}
            </p>
            <Link
              href="/manage-subscription"
              onClick={onNavigate}
              className="mt-2 inline-flex text-xs font-semibold text-primary hover:underline"
            >
              Manage Subscription →
            </Link>
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="mt-3 inline-flex items-center gap-1 text-[11px] text-muted hover:text-primary"
            >
              <PanelLeftClose className="size-4" />
              Collapse
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}

function CrownIcon() {
  return (
    <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary">
      <CrownGlyph />
    </span>
  );
}

function CrownGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7Z" />
    </svg>
  );
}
