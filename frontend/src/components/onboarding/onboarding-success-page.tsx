"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, Calendar, CreditCard, Grid, Package, Scissors, Users } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { ApiRequestError, apiFetch } from "@/lib/auth-client";
import "../../styles/onboarding-success.css";

interface Feature {
  icon: React.ReactNode;
  title: string;
  description: string;
}

const features: Feature[] = [
  { icon: <Calendar size={32} />, title: "Manage Appointments", description: "Book, track and manage customer appointments." },
  { icon: <CreditCard size={32} />, title: "Create Bills (POS)", description: "Generate invoices, take payments and print receipts." },
  { icon: <Users size={32} />, title: "Add Staff", description: "Create staff accounts, set roles and track performance." },
  { icon: <Grid size={32} />, title: "View Reports", description: "Monitor revenue, expenses and salon growth." },
];

export function OnboardingSuccessPage() {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogTitle, setDialogTitle] = useState("");
  const [dialogText, setDialogText] = useState("");
  const [salonName, setSalonName] = useState("Your salon");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await apiFetch<{ salonName: string }>(
          "/api/v1/onboarding/status",
        );
        if (active && data.salonName) setSalonName(data.salonName);
      } catch (cause) {
        if (cause instanceof ApiRequestError && cause.status === 401) {
          router.push("/login");
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [router]);

  function showInfo(title: string, text: string) {
    setDialogTitle(title);
    setDialogText(text);
    setDialogOpen(true);
  }

  return (
    <div className="os-success-layout">
      <aside className="os-success-sidebar">
        <div className="os-success-brand">
          <Logo width={64} height={64} />
          <span>Salon<span className="os-success-purple">Desk</span></span>
        </div>
        <p className="os-success-tagline">SALON BUSINESS OPERATING SYSTEM</p>
        <nav className="os-success-steps" aria-label="Onboarding progress">
          <div className="os-success-step">
            <span className="os-success-dot">&#10003;</span> Salon Details
          </div>
          <div className="os-success-step">
            <span className="os-success-dot">&#10003;</span> Business Setup
          </div>
          <div className="os-success-step" aria-current="step">
            <span className="os-success-dot">3</span> Get Started
          </div>
        </nav>
        <div className="os-success-intro">
          <h1>Your salon is<br /> ready!</h1>
          <p>Your salon has been set up successfully. You can now start managing your business on SalonStudio.</p>
        </div>
        <img
          className="os-success-salon"
          src="/onboarding/success-salon.webp"
          alt="Purple salon chair and mirror"
          decoding="async"
        />
        <div className="os-success-next">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8 15 4 11l5-3C13 3 18 2 22 2c0 5-2 10-7 14l-3 5-4-4zM8 15l-4 5m1-6-3 3m8 2-3 3" />
            <circle cx="16" cy="8" r="2" />
          </svg>
          <div>
            <h3>What&rsquo;s next?</h3>
            <p>&#10003; &nbsp; Explore your dashboard</p>
            <p>&#10003; &nbsp; Add more services and staff</p>
            <p>&#10003; &nbsp; Start taking appointments</p>
            <p>&#10003; &nbsp; Create your first bill</p>
          </div>
        </div>
      </aside>

      <main className="os-success-main">
        <header className="os-success-hero">
          <img
            src="/onboarding/success-storefront.webp"
            alt="Salon storefront with success checkmark and confetti"
            decoding="async"
          />
          <h2>Salon Created Successfully! &#127881;</h2>
          <p>{salonName} is now live on SalonStudio.</p>
        </header>

        <section className="os-success-features" aria-label="Getting started features">
          {features.map(({ icon, title, description }) => (
            <article key={title}>
              {icon}
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </section>

        <div className="os-success-actions">
          <button className="os-success-btn primary" onClick={() => router.push("/subscription")}>
            <Package size={22} />
            Choose Your Plan <span aria-hidden="true">&#8594;</span>
          </button>
          <button className="os-success-btn" onClick={() => showInfo("Quick Tour", "Start by managing appointments, creating bills, adding staff and viewing reports.")}>
            <Scissors size={22} />
            Take a Quick Tour
          </button>
        </div>

        <div className="os-success-separator">or</div>

        <section className="os-success-mobile">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="5" y="2" width="14" height="20" rx="3" />
            <path d="M10 4h4m-3 15h2" />
          </svg>
          <div>
            <h3>Get the SalonStudio Mobile App</h3>
            <p>Manage your salon on the go.</p>
          </div>
          <button
            className="os-success-stores"
            onClick={() => showInfo("Mobile App", "Add your official Google Play and App Store links here.")}
            aria-label="Mobile app stores"
          >
            <img src="/onboarding/success-stores.webp" alt="Get it on Google Play; Download on the App Store" />
          </button>
        </section>
      </main>

      <dialog id="info" className="os-success-dialog">
        <h2 id="dialogTitle" className="os-success-dialog-title" />
        <p id="dialogText" className="os-success-dialog-text" />
        <button className="os-success-btn" onClick={() => (document.getElementById("info") as HTMLDialogElement)?.close()}>
          Close
        </button>
      </dialog>
    </div>
  );
}
