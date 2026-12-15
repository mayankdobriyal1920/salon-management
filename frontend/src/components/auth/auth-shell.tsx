import type { LucideIcon } from "lucide-react";
import { BarChart3, CalendarDays, CreditCard, Users } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import type { ReactNode } from "react";
import "../../styles/auth.css";

const defaultFeatures: { icon: LucideIcon; label: string }[] = [
  { icon: CalendarDays, label: "Appointments & Walk-ins" },
  { icon: Users, label: "Customer CRM & Loyalty" },
  { icon: CreditCard, label: "Billing, Payments & GST" },
  { icon: BarChart3, label: "Reports & Business Insights" },
];

export function AuthShell({
  headlineBefore,
  headlineAccent,
  body,
  features = defaultFeatures,
  children,
}: {
  headlineBefore: string;
  headlineAccent: string;
  body: string;
  features?: { icon: LucideIcon; label: string }[];
  children: ReactNode;
}) {
  return (
    <main className="auth-stage">
      <svg
        className="auth-waves"
        viewBox="0 0 1648 928"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          fill="#f0e9fa"
          d="M0 0H303C230 73 135 48 62 112L0 174Z"
        />
        <path
          fill="#eee4fc"
          d="M0 776C145 735 280 831 481 928H0Z"
        />
        <path
          fill="#e4d0f8"
          d="M0 836C113 799 170 849 270 928H0Z"
        />
      </svg>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="auth-photo"
        src="/auth/salon-interior.jpg"
        alt="Elegant purple salon interior"
      />

      <section className="auth-intro">
        <div className="auth-dash" />
        <h1>
          {headlineBefore} <span className="auth-purple">{headlineAccent}</span>
        </h1>
        <p>{body}</p>
        {features.map(({ icon: Icon, label }) => (
          <div key={label} className="auth-feature">
            <span className="auth-feature-icon">
              <Icon size={22} aria-hidden="true" />
            </span>
            <span>{label}</span>
          </div>
        ))}
      </section>

      <section className="auth-card">
        <div className="auth-brand">
          <span className="auth-brand-mark">
            <Logo width={48} height={48} />
          </span>
          <span className="auth-brand-name">
            Salon<span className="auth-purple">Desk</span>
          </span>
        </div>
        <p className="auth-tagline">SALON BUSINESS OPERATING SYSTEM</p>
        {children}
      </section>
    </main>
  );
}
