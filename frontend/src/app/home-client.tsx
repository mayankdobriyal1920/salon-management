"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Check,
  CreditCard,
  Users,
  Scissors,
  User,
  LayoutDashboard,
  Package,
  BarChart3,
  Share2,
} from "lucide-react";
import { getAuthToken } from "@/store/authStore";
import {
  FaqList,
  JsonLd,
  MarketingShell,
} from "@/components/marketing/marketing-shell";
import {
  FAQS,
  FEATURES,
  PLANS,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
} from "@/lib/seo";

const softwareJsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "@id": `${SITE_URL}/#software`,
  name: SITE_NAME,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  inLanguage: "en-IN",
  offers: PLANS.map((plan) => ({
    "@type": "Offer",
    name: `${SITE_NAME} ${plan.name}`,
    price: String(plan.price),
    priceCurrency: "INR",
    description: plan.description,
    url: `${SITE_URL}/pricing`,
    availability: "https://schema.org/InStock",
  })),
  featureList: FEATURES.map((f) => f.name),
  publisher: { "@id": `${SITE_URL}/#organization` },
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: { "@type": "Answer", text: item.answer },
  })),
};

const FEATURE_ICONS: Record<string, React.ElementType> = {
  "Appointments & Walk-ins": Calendar,
  "Billing, POS & GST": CreditCard,
  "Customer Management & Loyalty": Users,
  "Services, Add-ons & Packages": Scissors,
  "Staff Management": User,
  Dashboard: LayoutDashboard,
  Inventory: Package,
  "Reports & Analytics": BarChart3,
  "Marketing Dashboard": Share2,
};

export function HomeClient() {
  const router = useRouter();
  const token = getAuthToken();

  // Sticky bottom CTA visibility state
  const heroRef = useRef<HTMLDivElement>(null);
  const finalCtaRef = useRef<HTMLDivElement>(null);
  const [showBottomCta, setShowBottomCta] = useState(false);

  useEffect(() => {
    if (token) {
      router.replace("/dashboard");
    }
  }, [router, token]);

  useEffect(() => {
    if (typeof window === "undefined" || !("IntersectionObserver" in window)) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === heroRef.current) {
            setShowBottomCta(!entry.isIntersecting);
          }
          if (entry.target === finalCtaRef.current && entry.isIntersecting) {
            setShowBottomCta(false);
          }
        }
      },
      { threshold: 0.1 },
    );
    const hero = heroRef.current;
    const finalCta = finalCtaRef.current;
    if (hero) observer.observe(hero);
    if (finalCta) observer.observe(finalCta);
    return () => observer.disconnect();
  }, []);

  if (token) return null;

  const annualSavings = 999 * 12 - 9999; // ₹1,989

  return (
    <>
      <MarketingShell>
      <JsonLd data={softwareJsonLd} />
      <JsonLd data={faqJsonLd} />

      {/* 02-07. Hero section */}
      <section className="mk-hero" ref={heroRef}>
        <div className="mk-wrap">
          <div className="mk-hero-content">
            <span className="mk-hero-badge">Salon Business Operating System</span>
            <h1 className="mk-hero-title">
              Run your salon smarter with <span className="mk-brand-name">SalonDesk</span>
            </h1>
            <p className="mk-hero-lead">
              Manage appointments, customers, staff, GST billing, inventory and
              business insights in one simple platform built for modern salons.
              Start with a free 1-month trial with every feature unlocked.
            </p>
            <div className="mk-hero-cta-row">
              <Link href="/signup" className="mk-btn mk-btn-primary mk-btn-full">
                Start free for 1 month<span className="mk-btn-arrow">→</span>
              </Link>
              <Link href="/pricing" className="mk-btn mk-btn-ghost mk-btn-full">
                View pricing
              </Link>
            </div>
            <div className="mk-hero-reassurance">
              <span className="mk-reassurance-item">
                <Check className="mk-reassurance-check" aria-hidden="true" />
                No credit card required
              </span>
              <span className="mk-reassurance-item">
                <Check className="mk-reassurance-check" aria-hidden="true" />
                All features unlocked
              </span>
              <span className="mk-reassurance-item">
                <Check className="mk-reassurance-check" aria-hidden="true" />
                Built for Indian salons
              </span>
            </div>
          </div>

          {/* 08. Product dashboard preview */}
          <div className="mk-hero-preview">
            <div className="mk-preview-card">
              <div className="mk-preview-header">
                <span className="mk-preview-title">Today&apos;s Dashboard</span>
                <span className="mk-preview-time">10:42 AM</span>
              </div>
              <div className="mk-preview-stats">
                <div className="mk-preview-stat">
                  <span className="mk-preview-stat-value">12</span>
                  <span className="mk-preview-stat-label">Appointments</span>
                </div>
                <div className="mk-preview-stat">
                  <span className="mk-preview-stat-value">₹48,500</span>
                  <span className="mk-preview-stat-label">Revenue Today</span>
                </div>
                <div className="mk-preview-stat">
                  <span className="mk-preview-stat-value">234</span>
                  <span className="mk-preview-stat-label">Customers</span>
                </div>
              </div>
              <div className="mk-preview-upcoming">
                <span className="mk-preview-upcoming-title">Next Appointment</span>
                <div className="mk-preview-upcoming-row">
                  <span className="mk-preview-upcoming-avatar">A</span>
                  <div className="mk-preview-upcoming-info">
                    <strong>Anita Sharma</strong>
                    <span>Hair Cut & Styling · 11:00 AM</span>
                  </div>
                </div>
              </div>
              <div className="mk-preview-actions">
                <button className="mk-preview-action">New Booking</button>
                <button className="mk-preview-action">Check-in</button>
                <button className="mk-preview-action">Daily Report</button>
              </div>
              <div className="mk-preview-chart">
                <svg
                  viewBox="0 0 100 40"
                  className="mk-preview-chart-svg"
                  aria-hidden="true"
                  preserveAspectRatio="none"
                >
                  <polyline
                    points="0,32 20,24 40,16 60,8 80,14 100,4"
                    fill="none"
                    stroke="var(--primary)"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 09. Business highlights grid */}
      <section className="mk-section" id="highlights">
        <div className="mk-wrap">
          <div className="mk-highlights-grid">
            <div className="mk-highlight-card">
              <div className="mk-highlight-icon"><Calendar className="size-5" aria-hidden="true" /></div>
              <strong className="mk-highlight-value">9</strong>
              <span className="mk-highlight-label">Core Modules</span>
            </div>
            <div className="mk-highlight-card">
              <div className="mk-highlight-icon"><CreditCard className="size-5" aria-hidden="true" /></div>
              <strong className="mk-highlight-value">₹0</strong>
              <span className="mk-highlight-label">First Month</span>
            </div>
            <div className="mk-highlight-card">
              <div className="mk-highlight-icon"><Package className="size-5" aria-hidden="true" /></div>
              <strong className="mk-highlight-value">₹9,999</strong>
              <span className="mk-highlight-label">Annual Access</span>
            </div>
            <div className="mk-highlight-card">
              <div className="mk-highlight-icon"><BarChart3 className="size-5" aria-hidden="true" /></div>
              <strong className="mk-highlight-value">GST</strong>
              <span className="mk-highlight-label">Billing & Invoices</span>
            </div>
          </div>
        </div>
      </section>

      {/* 10-11. Features section */}
      <section className="mk-section mk-section-alt" id="features">
        <div className="mk-wrap">
          <div className="mk-section-head">
            <h2 className="mk-section-title">Everything your salon needs</h2>
            <p className="mk-section-desc">
              SalonDesk brings your daily operations together so your team can
              spend less time on admin and more time with clients.
            </p>
          </div>
          <div className="mk-features-grid">
            {FEATURES.map((feature) => {
              const Icon = FEATURE_ICONS[feature.name] || Users;
              return (
                <article className="mk-feature-card" key={feature.name}>
                  <div className="mk-feature-icon"><Icon className="size-5" aria-hidden="true" /></div>
                  <h3 className="mk-feature-title">{feature.name}</h3>
                  <p className="mk-feature-desc">{feature.description}</p>
                </article>
              );
            })}
            <article className="mk-feature-card mk-feature-full">
              <div className="mk-feature-icon"><BarChart3 className="size-5" aria-hidden="true" /></div>
              <h3 className="mk-feature-title">Dashboard & Analytics</h3>
              <p className="mk-feature-desc">
                A single operations overview of your salon&apos;s day, bookings and revenue.
              </p>
            </article>
          </div>
          <div className="mk-feature-cta">
            <Link href="/features" className="mk-btn mk-btn-ghost mk-btn-full">
              Explore All Features<span className="mk-btn-arrow">→</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 12-14. Pricing section */}
      <section className="mk-section" id="pricing">
        <div className="mk-wrap">
          <div className="mk-section-head">
            <h2 className="mk-section-title">Simple, transparent pricing</h2>
            <p className="mk-section-desc">
              Try everything free for one month, then choose the plan that fits
              your salon.
            </p>
          </div>

          {/* Free trial promotional card */}
          <div className="mk-free-promo">
            <span className="mk-free-promo-badge">Free Trial</span>
            <h3 className="mk-free-promo-title">Start with the Free Plan</h3>
            <p className="mk-free-promo-desc">
              ₹0 for the first month — all 9 modules unlocked, no credit card required.
            </p>
            <Link href="/signup" className="mk-btn mk-btn-primary mk-btn-full">
              Start Free
            </Link>
          </div>

          {/* Segmented control */}
          <div className="mk-segmented-control">
            <button
              type="button"
              className="mk-segment mk-segment-active"
              aria-pressed="true"
            >
              Monthly
            </button>
            <button type="button" className="mk-segment" aria-pressed="false">
              Yearly
            </button>
          </div>

          {/* Selected plan (Yearly default) */}
          <div className="mk-plan-card">
            <span className="mk-plan-badge">Best Value</span>
            <h3 className="mk-plan-name">Yearly Plan</h3>
            <div className="mk-plan-price">
              <span className="mk-plan-currency">₹</span>
              <span className="mk-plan-value">9,999</span>
              <span className="mk-plan-period">/ year</span>
            </div>
            <p className="mk-plan-desc">
              Full access to every SalonDesk module for 12 months, including
              Inventory, Reports &amp; Analytics, and Marketing Dashboard.
            </p>
            <ul className="mk-plan-benefits">
              <li><Check className="mk-benefit-check" aria-hidden="true" /> All 9 modules unlocked</li>
              <li><Check className="mk-benefit-check" aria-hidden="true" /> Full feature access</li>
              <li><Check className="mk-benefit-check" aria-hidden="true" /> Best annual savings</li>
            </ul>
            <p className="mk-plan-savings">
              Save ₹{annualSavings} per year vs monthly billing
            </p>
            <Link href="/signup" className="mk-btn mk-btn-primary mk-btn-full">
              Get Started
            </Link>
          </div>
        </div>
      </section>

      {/* 15. FAQ section */}
      <section className="mk-section mk-section-alt" id="faq">
        <div className="mk-wrap">
          <div className="mk-section-head">
            <h2 className="mk-section-title">Frequently asked questions</h2>
            <p className="mk-section-desc">Clear answers about SalonDesk, features and pricing.</p>
          </div>
          <FaqList />
        </div>
      </section>

      {/* 16. Final conversion CTA */}
      <section className="mk-final-cta" ref={finalCtaRef}>
        <div className="mk-wrap">
          <div className="mk-final-cta-card">
            <h2 className="mk-final-cta-title">Ready to simplify your salon?</h2>
            <p className="mk-final-cta-desc">
              Start your free month with all features unlocked.
            </p>
            <div className="mk-final-cta-reassurance">No credit card required.</div>
            <Link href="/signup" className="mk-btn mk-btn-primary mk-btn-full">
              Start Free Today<span className="mk-btn-arrow">→</span>
            </Link>
          </div>
        </div>
      </section>
    </MarketingShell>

    {/* 18. Sticky bottom CTA (mobile only) */}
    {showBottomCta && (
      <div className="mk-bottom-cta">
        <div className="mk-bottom-cta-content">
          <span className="mk-bottom-cta-label">Free for 1 month</span>
          <Link href="/signup" className="mk-bottom-cta-btn">
            Start Free →
          </Link>
        </div>
      </div>
    )}
    </>
  );
}
