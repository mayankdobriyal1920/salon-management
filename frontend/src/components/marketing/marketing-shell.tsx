"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { X, Menu, ChevronRight } from "lucide-react";
import { CONTACT_EMAIL, FAQS, jsonLd } from "@/lib/seo";
import "@/styles/marketing.css";

/* ------------------------------------------------------------------ */
/* Header — sticky mobile app bar                                     */
/* ------------------------------------------------------------------ */

export function MarketingHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  const toggleMenu = useCallback(() => setMenuOpen((prev) => !prev), []);

  return (
    <header className="mk-header">
      <div className="mk-wrap mk-header-inner">
        <Link href="/" className="mk-brand" aria-label="SalonDesk home">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo is a static brand asset */}
          <img src="/official-logo.png" alt="" width={32} height={32} />
          <span>SalonDesk</span>
        </Link>

        <button
          type="button"
          className="mk-menu-toggle"
          aria-label="Open navigation menu"
          aria-expanded={menuOpen}
          onClick={toggleMenu}
        >
          {menuOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
        </button>

        <Link href="/login" className="mk-btn mk-btn-ghost mk-btn-mobile">
          Log in
        </Link>
      </div>

      {/* Slide-in navigation drawer */}
      <nav
        className={`mk-nav-drawer${menuOpen ? " mk-nav-drawer-open" : ""}`}
        aria-label="Primary navigation"
      >
        <div className="mk-nav-drawer-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />
        <div className="mk-nav-drawer-panel">
          <div className="mk-nav-drawer-head">
            <Link href="/" className="mk-brand" aria-label="SalonDesk home">
              {/* eslint-disable-next-line @next/next/no-img-element -- logo is a static brand asset */}
              <img src="/official-logo.png" alt="" width={28} height={28} />
              <span>SalonDesk</span>
            </Link>
            <button
              type="button"
              className="mk-nav-drawer-close"
              aria-label="Close menu"
              onClick={() => setMenuOpen(false)}
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          <ul className="mk-nav-drawer-list" role="navigation">
            <li>
              <Link href="/" onClick={() => setMenuOpen(false)} className="mk-nav-drawer-link" aria-current="page">
                <span className="mk-nav-icon">⌂</span>
                Home
              </Link>
            </li>
            <li>
              <Link href="/features" onClick={() => setMenuOpen(false)} className="mk-nav-drawer-link">
                <span className="mk-nav-icon">★</span>
                Features
              </Link>
            </li>
            <li>
              <Link href="/pricing" onClick={() => setMenuOpen(false)} className="mk-nav-drawer-link">
                <span className="mk-nav-icon">₊</span>
                Pricing
              </Link>
            </li>
            <li>
              <Link href="/privacy" onClick={() => setMenuOpen(false)} className="mk-nav-drawer-link">
                <span className="mk-nav-icon">🔒</span>
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/terms" onClick={() => setMenuOpen(false)} className="mk-nav-drawer-link">
                <span className="mk-nav-icon">📄</span>
                Terms of Service
              </Link>
            </li>
            <li className="mk-divider" aria-hidden="true" />
            <li>
              <Link href="/login" onClick={() => setMenuOpen(false)} className="mk-nav-drawer-link">
                <span className="mk-nav-icon">🔑</span>
                Log In
              </Link>
            </li>
            <li>
              <Link href="/signup" onClick={() => setMenuOpen(false)} className="mk-nav-drawer-link mk-nav-drawer-link-primary">
                <span className="mk-nav-icon">🚀</span>
                Start Free
              </Link>
            </li>
          </ul>
        </div>
      </nav>
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Footer — redesigned                                                */
/* ------------------------------------------------------------------ */

export function MarketingFooter() {
  return (
    <footer className="mk-footer">
      <div className="mk-wrap mk-footer-inner">
        <div className="mk-footer-brand">
          <Link href="/" className="mk-brand" aria-label="SalonDesk home">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo is a static brand asset */}
            <img src="/official-logo.png" alt="" width={24} height={24} />
            <span>SalonDesk</span>
          </Link>
          <p className="mk-footer-desc">
            Salon management software for modern salons — appointments, billing
            &amp; GST, customers, staff, inventory, reports and marketing.
          </p>
          <p className="mk-footer-contact">
            Questions? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          </p>
        </div>
        <nav className="mk-footer-nav" aria-label="Footer navigation">
          <div className="mk-footer-nav-col">
            <Link href="/">Home</Link>
            <Link href="/features">Features</Link>
            <Link href="/pricing">Pricing</Link>
          </div>
          <div className="mk-footer-nav-col">
            <Link href="/privacy">Privacy Policy</Link>
            <Link href="/terms">Terms of Service</Link>
          </div>
        </nav>
        <p className="mk-footer-copy">
          © {new Date().getFullYear()} SalonDesk. All rights reserved.
        </p>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------ */
/* Shell                                                              */
/* ------------------------------------------------------------------ */

export function MarketingShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mk-root">
      <MarketingHeader />
      <main>{children}</main>
      <MarketingFooter />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* FAQ accordion — native mobile accordion                            */
/* ------------------------------------------------------------------ */

export function FaqList({ items = FAQS }: { items?: ReadonlyArray<{ question: string; answer: string }> }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const toggle = useCallback(
    (index: number) => {
      setOpenIndex((prev) => (prev === index ? null : index));
    },
    [],
  );

  // Close on Escape
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenIndex(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="mk-faq">
      {items.map((item, index) => {
        const isOpen = openIndex === index;
        return (
          <details
            key={item.question}
            className="mk-faq-item"
            open={isOpen}
            onToggle={() => {
              // Native details toggles are uncontrolled; we sync via the
              // click handler on the summary instead.
            }}
          >
            <summary
              className="mk-faq-summary"
              onClick={(event) => {
                event.preventDefault();
                toggle(index);
              }}
            >
              <span className="mk-faq-question">{item.question}</span>
              <ChevronRight className="mk-faq-chevron" aria-hidden="true" />
            </summary>
            {isOpen && <p className="mk-faq-answer">{item.answer}</p>}
          </details>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* JSON-LD                                                            */
/* ------------------------------------------------------------------ */

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLd(data) }}
    />
  );
}
