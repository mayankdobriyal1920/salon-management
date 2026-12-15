"use client";

import { usePathname } from "next/navigation";
import { LockKeyhole } from "lucide-react";

const UPCOMING_PREFIXES = [
  "memberships",
  "packages",
  "inventory",
  "marketing",
  "online-booking",
];

function prettify(segment: string): string {
  return segment
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function PlaceholderPage({ title }: { title?: string }) {
  const pathname = usePathname() || "/";
  const segments = pathname.split("/").filter(Boolean);
  const heading = title ?? prettify(segments.at(-1) ?? "Dashboard");
  const isUpcoming =
    segments.length > 0 && UPCOMING_PREFIXES.includes(segments[0]);

  return (
    <div className="mx-auto w-full max-w-5xl">
      <nav
        aria-label="Breadcrumb"
        className="mb-3 text-caption text-muted"
      >
        SalonDesk <span className="px-1">/</span>
        {segments.length === 0 ? "Dashboard" : segments.map(prettify).join(" / ")}
      </nav>
      <div className="rounded-card border border-border bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-page-title font-bold text-foreground">
              {heading}
            </h1>
            <p className="mt-1 text-sm text-muted">
              Navigation placeholder for the application shell (G-01).
            </p>
          </div>
          {isUpcoming && (
            <span className="inline-flex items-center gap-1 rounded-pill bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary">
              <LockKeyhole className="size-3.5" aria-hidden="true" />
              Available in R2
            </span>
          )}
        </div>
        <p className="mt-6 max-w-2xl text-sm text-secondary">
          This route exists so sidebar active states, expandable groups and
          role-based navigation can be verified. Screen content is tracked in{" "}
          <code className="rounded bg-background px-1.5 py-0.5 text-xs">
            frontend/tasks/SalonDesk_UI_Tasks.md
          </code>
          .
        </p>
      </div>
    </div>
  );
}
