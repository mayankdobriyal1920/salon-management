// Canonical SEO facts for SalonStudio. Shared by metadata, JSON-LD, sitemap,
// robots, and public marketing pages so Google and AI systems get one source of truth.
export const SITE_URL = "https://salonstudio.space";
export const SITE_NAME = "SalonStudio";
export const SITE_TAGLINE = "Salon Management Software for Modern Salons";
export const SITE_DESCRIPTION =
  "SalonStudio is an all-in-one salon management platform for appointments, billing and GST, customers, staff, inventory, reports, and marketing — built for salons in India.";
export const CONTACT_EMAIL = "info@salonstudio.space";

export const PLANS = [
  {
    name: "Free",
    code: "free",
    price: 0,
    priceLabel: "₹0",
    period: "1 month",
    billingCycle: "monthly",
    durationMonths: 1,
    description:
      "One-month free trial with every SalonStudio feature unlocked, no card required.",
    includesAll: true,
  },
  {
    name: "Monthly",
    code: "monthly",
    price: 999,
    priceLabel: "₹999",
    period: "month",
    billingCycle: "monthly",
    durationMonths: 1,
    description:
      "Core salon operations — appointments, billing & GST, customers, services and staff — with all features unlocked including inventory, reports & analytics, and marketing dashboard.",
    includesAll: true,
  },
  {
    name: "Yearly",
    code: "yearly",
    price: 9999,
    priceLabel: "₹9,999",
    period: "year",
    billingCycle: "yearly",
    durationMonths: 12,
    description:
      "Full access to every SalonStudio module for 12 months, including Inventory, Reports & Analytics, and Marketing Dashboard.",
    includesAll: true,
  },
] as const;

export const FEATURES = [
  {
    name: "Appointments & Walk-ins",
    description:
      "Manage appointments, walk-ins, calendars and customer booking history from one dashboard.",
    gate: "appointments",
  },
  {
    name: "Billing, POS & GST",
    description:
      "Create invoices, record payments, apply GST and issue receipts for every salon visit.",
    gate: "billing",
  },
  {
    name: "Customer Management & Loyalty",
    description:
      "Keep customer profiles, visit history, contact details and loyalty tracking in one place.",
    gate: "customers",
  },
  {
    name: "Services, Add-ons & Packages",
    description:
      "Configure service catalogs, add-ons, bundles, packages and offers with category-wise pricing.",
    gate: "services",
  },
  {
    name: "Staff Management",
    description:
      "Track staff profiles, attendance, commissions, performance and documents.",
    gate: "staff",
  },
  {
    name: "Dashboard",
    description:
      "A single operations overview of your salon's day, bookings and revenue.",
    gate: "dashboard",
  },
  {
    name: "Inventory",
    description:
      "Track products, stock levels, purchase orders and suppliers.",
    gate: "inventory",
  },
  {
    name: "Reports & Analytics",
    description:
      "Understand revenue, services, staff performance and business trends.",
    gate: "reportsAnalytics",
  },
  {
    name: "Marketing Dashboard",
    description:
      "Plan campaigns and view marketing insights for salon growth.",
    gate: "marketingDashboard",
  },
] as const;

export const FAQS = [
  {
    question: "What is SalonStudio?",
    answer:
      "SalonStudio is salon management software that helps salon owners run appointments, billing and GST invoices, customer records, services, staff, inventory, reports and marketing from a single web application.",
  },
  {
    question: "How much does SalonStudio cost?",
    answer:
      "SalonStudio offers a free 1-month plan with all features unlocked (₹0), a Monthly plan at ₹999 per month with core operations features, and a Yearly plan at ₹9,999 per year with all features unlocked including Inventory, Reports & Analytics, and the Marketing Dashboard.",
  },
  {
    question: "Are any features excluded from any plan?",
    answer:
      "No. Every SalonStudio plan — Free (₹0), Monthly (₹999) and Yearly (₹9,999) — includes all features unlocked: appointments, billing & GST, customers, services, staff, dashboard, inventory, reports & analytics, and marketing dashboard.",
  },
  {
    question: "Is there a free trial?",
    answer:
      "Yes. SalonStudio's Free plan gives you 1 month of full access with every feature unlocked at ₹0, so you can evaluate the complete platform before choosing a paid plan.",
  },
  {
    question: "Who is SalonStudio built for?",
    answer:
      "SalonStudio is built for salon owners, managers and receptionists who want to digitize bookings, billing, GST invoicing, customer loyalty and staff operations in one place.",
  },
  {
    question: "Does SalonStudio support GST billing?",
    answer:
      "Yes. SalonStudio includes billing and invoicing with GST support, configurable invoice prefixes and business settings tailored for salons in India.",
  },
  {
    question: "Can I manage staff attendance and commissions?",
    answer:
      "Yes. SalonStudio includes staff profiles, attendance tracking, commission management, performance views and staff document storage.",
  },
  {
    question: "How do I get started with SalonStudio?",
    answer:
      "Create an account at /signup, verify your email, complete salon onboarding, choose a plan, and start using the dashboard. The Free plan unlocks all features for the first month.",
  },
] as const;

// Public routes that should be indexed by Google & AI crawlers.
// Everything else in the app inherits noindex from the root layout.
export const PUBLIC_ROUTES = ["/", "/features", "/pricing", "/login", "/signup", "/privacy", "/terms"] as const;

export function jsonLd(data: Record<string, unknown>) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
