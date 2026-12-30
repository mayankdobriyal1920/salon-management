"use client";

import type { Metadata } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Calendar, Headphones, Mail, Phone, Receipt } from "lucide-react";
import { SITE_NAME, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = {
  title: `Page not found — ${SITE_NAME}`,
  description:
    "The page you're looking for doesn't exist. Return to your salon dashboard.",
  alternates: { canonical: `${SITE_URL}/dashboard` },
  robots: { index: false, follow: false },
};

function prettify(segment: string): string {
  return segment
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export default function NotFoundPage() {
  const pathname = usePathname() || "/";
  const segments = pathname.split("/").filter(Boolean);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
      <nav
        aria-label="Breadcrumb"
        className="mb-6 flex items-center gap-1 text-caption text-muted"
      >
        <Link
          href="/dashboard"
          className="flex items-center gap-1 hover:text-primary transition-colors"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Dashboard
        </Link>
        <span className="px-1">/</span>
        <span>{segments.map(prettify).join(" / ")}</span>
      </nav>

      <div className="rounded-card border border-border bg-surface p-8 sm:p-12 shadow-card">
        <div className="flex flex-col items-center justify-center text-center gap-4 sm:gap-6 mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-error-soft text-error mb-2">
            <Headphones className="size-8" aria-hidden="true" />
          </div>
          <h1 className="text-page-title-lg font-bold text-foreground tracking-tight sm:text-page-title-lg">
            Page not found
          </h1>
          <p className="text-lg text-muted max-w-sm">
            We couldn&rsquo;t find anything at <code className="font-mono text-sm">{pathname}</code>.
            It may have been moved or deleted.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Link
            href="/dashboard"
            className="group flex flex-col items-center justify-center gap-2 rounded-card border border-border bg-surface p-5 hover:border-primary/50 hover:bg-primary-pale transition-all"
          >
            <div className="w-10 h-10 rounded-lg bg-primary-soft text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-colors">
              <ArrowLeft className="size-5" aria-hidden="true" />
            </div>
            <h3 className="font-semibold text-foreground">Back to dashboard</h3>
            <span className="text-xs text-muted">View today&rsquo;s appointments</span>
          </Link>

          <Link
            href="/appointments"
            className="group flex flex-col items-center justify-center gap-2 rounded-card border border-border bg-surface p-5 hover:border-primary/50 hover:bg-primary-pale transition-all"
          >
            <div className="w-10 h-10 rounded-lg bg-primary-soft text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-colors">
              <Calendar className="size-5" aria-hidden="true" />
            </div>
            <h3 className="font-semibold text-foreground">Appointments</h3>
            <span className="text-xs text-muted">Book &amp; manage bookings</span>
          </Link>

          <Link
            href="/billing/new"
            className="group flex-col items-center justify-center gap-2 rounded-card border border-border bg-surface p-5 hover:border-primary/50 hover:bg-primary-pale transition-all"
          >
            <div className="w-10 h-10 rounded-lg bg-primary-soft text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-colors">
              <Receipt className="size-5" aria-hidden="true" />
            </div>
            <h3 className="font-semibold text-foreground">New bill</h3>
            <span className="text-xs text-muted">Create a GST invoice</span>
          </Link>
        </div>

        <div className="mt-10 pt-8 border-t border-border">
          <h2 className="font-semibold text-foreground mb-4">Still stuck?</h2>
          <p className="text-muted mb-6">
            If you think this page should exist, reach out to support and
            we&rsquo;ll help you get back to work.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-card border border-border bg-surface p-4">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-info-soft text-info flex items-center justify-center">
                  <Mail className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-semibold text-foreground">Email support</p>
                  <p className="text-sm text-muted">
                    support@salondesk.example
                  </p>
                </div>
              </div>
            </div>
            <div className="rounded-card border border-border bg-surface p-4">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-info-soft text-info flex items-center justify-center">
                  <Phone className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-semibold text-foreground">Call us</p>
                  <p className="text-sm text-muted">+91 8000 123 456</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
