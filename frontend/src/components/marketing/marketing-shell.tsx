import Link from "next/link";
import { CONTACT_EMAIL, FAQS, jsonLd } from "@/lib/seo";
import "@/styles/marketing.css";

export function MarketingHeader() {
  return (
    <header className="mk-header">
      <div className="mk-wrap mk-header-inner">
        <Link href="/" className="mk-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/official-logo.png" alt="SalonDesk logo" width={36} height={36} />
          <span>SalonDesk</span>
        </Link>
        <nav className="mk-nav" aria-label="Primary navigation">
          <Link href="/features">Features</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
        <div className="mk-actions">
          <Link href="/login" className="mk-btn mk-btn-ghost">
            Log in
          </Link>
          <Link href="/signup" className="mk-btn mk-btn-primary">
            Start free
          </Link>
        </div>
      </div>
    </header>
  );
}

export function MarketingFooter() {
  return (
    <footer className="mk-footer">
      <div className="mk-wrap mk-footer-inner">
        <div>
          <strong>SalonDesk</strong> — Salon management software for modern salons.
          <br />
          Questions? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </div>
        <nav aria-label="Footer navigation">
          <Link href="/">Home</Link>
          <Link href="/features">Features</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/terms">Terms of Service</Link>
        </nav>
      </div>
    </footer>
  );
}

export function MarketingShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mk-root">
      <MarketingHeader />
      <main>{children}</main>
      <MarketingFooter />
    </div>
  );
}

export function FaqList({ items = FAQS }: { items?: ReadonlyArray<{ question: string; answer: string }> }) {
  return (
    <div className="mk-faq">
      {items.map((item) => (
        <details key={item.question}>
          <summary>{item.question}</summary>
          <p>{item.answer}</p>
        </details>
      ))}
    </div>
  );
}

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLd(data) }}
    />
  );
}
