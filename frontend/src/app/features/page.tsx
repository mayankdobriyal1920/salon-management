import type { Metadata } from "next";
import Link from "next/link";
import { FaqList, JsonLd, MarketingShell } from "@/components/marketing/marketing-shell";
import { FAQS, FEATURES, SITE_NAME, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Salon Management Features",
  description:
    "Explore every SalonStudio feature: appointments and walk-ins, GST billing and POS, customer CRM and loyalty, services and packages, staff attendance and commissions, inventory, reports and marketing dashboard.",
  alternates: { canonical: "/features" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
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
    { "@type": "ListItem", position: 2, name: "Features", item: `${SITE_URL}/features` },
  ],
};

export default function FeaturesPage() {
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={faqJsonLd} />

      <section className="mk-hero">
        <div className="mk-wrap">
          <span className="mk-eyebrow">Features</span>
          <h1>Everything you need to run a salon</h1>
          <p className="mk-lead">
            {SITE_NAME} covers the full salon workflow — from booking and
            billing to staff performance and growth insights. Every module works
            together in one workspace.
          </p>
          <div className="mk-cta-row">
            <Link href="/signup" className="mk-btn mk-btn-primary">
              Try all features free
            </Link>
            <Link href="/pricing" className="mk-btn mk-btn-ghost">
              Compare plans
            </Link>
          </div>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-wrap">
          <div className="mk-section-head">
            <h2>Complete feature list</h2>
            <p>
              All nine modules are unlocked on the Free 1-month trial and the
              Yearly plan. The Monthly plan includes the first six core
              operations modules.
            </p>
          </div>
          <div className="mk-grid-3">
            {FEATURES.map((feature) => (
              <article className="mk-card" key={feature.name}>
                <h3>{feature.name}</h3>
                <p>{feature.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-section mk-section-alt" id="faq">
        <div className="mk-wrap">
          <div className="mk-section-head">
            <h2>Questions about SalonStudio features</h2>
          </div>
          <FaqList />
        </div>
      </section>
    </MarketingShell>
  );
}
