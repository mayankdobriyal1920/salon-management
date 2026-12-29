import type { Metadata } from "next";
import Link from "next/link";
import { FaqList, JsonLd, MarketingShell } from "@/components/marketing/marketing-shell";
import {
  FAQS,
  FEATURES,
  PLANS,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  SITE_TAGLINE,
} from "@/lib/seo";

export const metadata: Metadata = {
  title: `${SITE_NAME} — ${SITE_TAGLINE}`,
  description:
    "SalonDesk is all-in-one salon management software: appointments, GST billing, customers, staff, inventory, reports and marketing. Start free for 1 month with all features unlocked.",
  alternates: { canonical: "/" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
  openGraph: {
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    type: "website",
  },
};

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

export default function HomePage() {
  return (
    <MarketingShell>
      <JsonLd data={softwareJsonLd} />
      <JsonLd data={faqJsonLd} />

      <section className="mk-hero">
        <div className="mk-wrap mk-hero-inner">
          <div>
            <span className="mk-eyebrow">Salon Business Operating System</span>
            <h1>
              Run your salon smarter with <span>SalonDesk</span>
            </h1>
            <p className="mk-lead">
              Manage appointments, customers, staff, GST billing, inventory and
              business insights in one simple platform built for modern salons.
              Start with a free 1-month trial with every feature unlocked.
            </p>
            <div className="mk-cta-row">
              <Link href="/signup" className="mk-btn mk-btn-primary">
                Start free — all features
              </Link>
              <Link href="/pricing" className="mk-btn mk-btn-ghost">
                See pricing
              </Link>
            </div>
            <p className="mk-trust">
              ₹0 for the first month · No credit card required · Built for salons in India
            </p>
          </div>
          <div className="mk-hero-card">
            <h2>Everything your salon needs, in one place</h2>
            <p>From the first booking to the final GST invoice.</p>
            <div className="mk-stat-grid">
              <div className="mk-stat">
                <strong>9</strong>
                <span>Core modules</span>
              </div>
              <div className="mk-stat">
                <strong>₹0</strong>
                <span>1-month full-access trial</span>
              </div>
              <div className="mk-stat">
                <strong>₹2,999</strong>
                <span>Full access per year</span>
              </div>
              <div className="mk-stat">
                <strong>GST</strong>
                <span>Invoicing &amp; receipts</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mk-section" id="features">
        <div className="mk-wrap">
          <div className="mk-section-head">
            <h2>All the tools to run and grow your salon</h2>
            <p>
              SalonDesk brings your daily operations together so your team can
              spend less time on admin and more time with clients.{" "}
              <Link href="/features">Explore every feature</Link>.
            </p>
          </div>
          <div className="mk-grid-3">
            {FEATURES.slice(0, 6).map((feature) => (
              <article className="mk-card" key={feature.name}>
                <h3>{feature.name}</h3>
                <p>{feature.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-section mk-section-alt" id="pricing">
        <div className="mk-wrap">
          <div className="mk-section-head">
            <h2>Simple, transparent pricing</h2>
            <p>
              Try everything free for one month, then choose the plan that fits
              your salon.{" "}
              <Link href="/pricing">Compare plans in detail</Link>.
            </p>
          </div>
          <div className="mk-price-grid">
            {PLANS.map((plan) => (
              <article
                className={`mk-plan${plan.code === "yearly" ? " mk-plan-featured" : ""}`}
                key={plan.code}
              >
                {plan.code === "yearly" && (
                  <span className="mk-plan-badge">Best value</span>
                )}
                <h3>{plan.name}</h3>
                <div className="mk-price">{plan.priceLabel}</div>
                <p className="mk-period">per {plan.period}</p>
                <p>{plan.description}</p>
                <ul>
                  {plan.includesAll ? (
                    <li>All 9 SalonDesk modules unlocked</li>
                  ) : (
                    <>
                      <li>Appointments, Billing &amp; GST</li>
                      <li>Customers, Services &amp; Staff</li>
                      <li className="mk-excluded">No Inventory</li>
                      <li className="mk-excluded">No Reports &amp; Analytics</li>
                      <li className="mk-excluded">No Marketing Dashboard</li>
                    </>
                  )}
                </ul>
                <Link
                  href="/signup"
                  className={`mk-btn ${plan.code === "yearly" ? "mk-btn-primary" : "mk-btn-ghost"}`}
                >
                  Get started
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-section" id="faq">
        <div className="mk-wrap">
          <div className="mk-section-head">
            <h2>Frequently asked questions</h2>
            <p>Clear answers about SalonDesk, features and pricing.</p>
          </div>
          <FaqList />
        </div>
      </section>
    </MarketingShell>
  );
}
