import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import "../../styles/legal.css";

export type LegalSection = {
  title: string;
  paragraphs?: string[];
  bullets?: string[];
};

const EFFECTIVE_DATE = "21 December 2026";

export function LegalPage({
  title,
  intro,
  sections,
}: {
  title: string;
  intro: string;
  sections: LegalSection[];
}) {
  return (
    <main className="lg-layout">
      <header className="lg-header">
        <Link href="/" className="lg-brand" aria-label="SalonStudio home">
          <Logo width={40} height={40} />
          <span>
            Salon<span className="lg-brand-purple">Desk</span>
          </span>
        </Link>
        <p>Salon business operating system</p>
      </header>

      <article className="lg-card">
        <h1>{title}</h1>
        <p className="lg-meta">Effective date: {EFFECTIVE_DATE}</p>
        <p className="lg-intro">{intro}</p>

        {sections.map((section) => (
          <section key={section.title} className="lg-section">
            <h2>{section.title}</h2>
            {section.paragraphs?.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {section.bullets && (
              <ul>
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}

        <section className="lg-section">
          <h2>Contact us</h2>
          <p>
            Questions about these terms or how we handle your data? Email{" "}
            <a href="mailto:info@salonstudio.space">info@salonstudio.space</a>.
          </p>
        </section>

        <footer className="lg-footer">
          <Link href="/">Back to SalonStudio</Link>
          <span aria-hidden="true">·</span>
          <Link href="/privacy">Privacy Policy</Link>
          <span aria-hidden="true">·</span>
          <Link href="/terms">Terms of Service</Link>
        </footer>
      </article>
    </main>
  );
}
