"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CreditCard,
  Receipt,
  ShoppingBag,
  type LucideIcon,
} from "lucide-react";
import "../../styles/billing-header.css";

export type BillingSubNavTab =
  | "New Bill (POS)"
  | "Invoices"
  | "Refunds & Adjustments"
  | "Payment History";

const SUB_NAV_TABS: Array<{
  label: BillingSubNavTab;
  icon: LucideIcon;
  href: string;
}> = [
  { label: "New Bill (POS)", icon: ShoppingBag, href: "/billing/new" },
  { label: "Invoices", icon: Receipt, href: "/billing/invoices" },
  { label: "Refunds & Adjustments", icon: CreditCard, href: "/billing/refunds" },
  { label: "Payment History", icon: CreditCard, href: "/billing/payments" },
];

export function BillingSubNav() {
  const pathname = usePathname();

  return (
    <nav className="billing-subnav" aria-label="Billing views">
      {SUB_NAV_TABS.map(({ label, icon: Icon, href }) => (
        <Link
          key={label}
          href={href}
          className={pathname === href ? "active" : ""}
          aria-current={pathname === href ? "page" : undefined}
        >
          <Icon className="size-4" aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}

export interface BillingPageHeaderProps {
  title?: string;
  subtitle?: string;
  actions?: Array<{
    label: string;
    icon?: React.ReactNode;
    primary?: boolean;
    onClick: () => void;
  }>;
}

export function BillingPageHeader({
  title = "Billing (POS)",
  subtitle = "Create and manage bills, invoices, refunds and payments.",
  actions = [],
}: BillingPageHeaderProps) {
  return (
    <>
      <section className="billing-page-head">
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        <div className="billing-head-actions">
          {actions.map(({ label, icon, primary, onClick }) => (
            <button
              key={label}
              type="button"
              className={primary ? "billing-primary" : ""}
              onClick={onClick}
            >
              {icon} {label}
            </button>
          ))}
        </div>
      </section>
      <BillingSubNav />
    </>
  );
}
