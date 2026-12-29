import type { Metadata } from "next";
import Link from "next/link";
import { FaqList, JsonLd, MarketingShell } from "@/components/marketing/marketing-shell";
import { FAQS, FEATURES, PLANS, SITE_NAME, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = {
  title: "SalonDesk Pricing — Free Trial, ₹1,999/Month & ₹2,999/Year",
  description:
    "SalonDesk pricing: Free 1-month trial with all features unlocked, Monthly plan at ₹1,999/month for core salon operations, and Yearly plan at ₹2,999/year with all features including Inventory, Reports & Analytics and Marketing Dashboard.",
  alternates: { canonical: "/pricing" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
};

const pricingJsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: SITE_NAME,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  url: SITE_URL,
  offers: PLANS.map((plan) => ({
    "@type": "Offer",
    name: `${SITE_NAME} ${plan.name}`,
    price: String(plan.price),
    priceCurrency: "INR",
    description: plan.description,
    url: `${SITE_URL}/pricing`,
    availability: "https://schema.org/InStock",
  })),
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

const breadcrumbJsonLd = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
    { "@type": "ListItem", position: 2, name: "Pricing", item: `${SITE_URL}/pricing` },
  ],
};

const EXCLUDED_ON_MONTHLY = new Set([
  "inventory",
  "reportsAnalytics",
  "marketingDashboard",
]);

export default function PricingPage() {
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={pricingJsonLd} />
      <JsonLd data={faqJsonLd} />

      <section className="mk-hero">
        <div className="mk-wrap">
          <span className="mk-eyebrow">Pricing</span>
          <h1>Simple plans for every salon</h1>
          <p className="mk-lead">
            Start with a free 1-month trial with all features unlocked. Then
            choose the monthly core plan or get full access for the entire year
            at ₹2,999.
          </p>
          <div className="mk-cta-row">
            <Link href="/signup" className="mk-btn mk-btn-primary">
              Start free
            </Link>
            <Link href="/features" className="mk-btn mk-btn-ghost">
              View features
            </Link>
          </div>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-wrap">
          <div className="mk-price-grid">
            {PLANS.map((plan) => (
              <article
                className={`mk-plan${plan.code === "yearly" ? " mk-plan-featured" : ""}`}
                key={plan.code}
              >
                {plan.code === "yearly" && (
                  <span className="mk-plan-badge">Best value</span>
                )}
                <h2>{plan.name}</h2>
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

      <section className="mk-section mk-section-alt">
        <div className="mk-wrap">
          <div className="mk-section-head">
            <h2>Compare features by plan</h2>
            <p>
              Every plan includes core salon operations. Inventory, Reports
              &amp; Analytics, and the Marketing Dashboard are available on the
              Free trial and Yearly plans.
            </p>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "14px",
                background: "var(--surface)",
              }}
            >
              <caption style={{ textAlign: "left", paddingBottom: 12, color: "var(--text-muted)" }}>
                SalonDesk plan feature comparison (INR)
              </caption>
              <thead>
                <tr style={{ background: "var(--primary-lavender)" }}>
                  <th scope="col" style={{ textAlign: "left", padding: "12px 16px" }}>
                    Feature
                  </th>
                  {PLANS.map((plan) => (
                    <th scope="col" key={plan.code} style={{ padding: "12px 16px" }}>
                      {plan.name} ({plan.priceLabel})
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FEATURES.map((feature) => (
                  <tr key={feature.gate} style={{ borderTop: "1px solid var(--border-soft)" }}>
                    <th scope="row" style={{ textAlign: "left", padding: "12px 16px", fontWeight: 600 }}>
                      {feature.name}
                    </th>
                    {PLANS.map((plan) => {
                      const included = plan.includesAll || !EXCLUDED_ON_MONTHLY.has(feature.gate);
                      return (
                        <td key={plan.code} style={{ textAlign: "center", padding: "12px 16px" }}>
                          {included ? "Included" : "Not included"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="mk-section" id="faq">
        <div className="mk-wrap">
          <div className="mk-section-head">
            <h2>Pricing FAQ</h2>
          </div>
          <FaqList />
        </div>
      </section>
    </MarketingShell>
  );
}
