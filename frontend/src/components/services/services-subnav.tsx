"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  Download,
  Layers,
  Scissors,
  Sparkles,
  Tag,
  type LucideIcon,
} from "lucide-react";
import "../../styles/services-header.css";

export type ServicesSubNavTab =
  | "Service List"
  | "Categories"
  | "Price Management"
  | "Add-ons"
  | "Service Bundles"
  | "Import/Export";

const SUB_NAV_TABS: Array<{
  label: ServicesSubNavTab;
  icon: LucideIcon;
  href: string;
}> = [
  { label: "Service List", icon: Scissors, href: "/services" },
  { label: "Categories", icon: Layers, href: "/services/categories" },
  { label: "Price Management", icon: Tag, href: "/services/price-management-dashboard" },
  { label: "Add-ons", icon: Sparkles, href: "/services/addon" },
  { label: "Service Bundles", icon: Boxes, href: "/services/bundles" },
  { label: "Import/Export", icon: Download, href: "/services/import-export" },
];

/**
 * Shared inner menu for every Services & Pricing view.
 * Reused by ServicesPageHeader so all service screens keep the same tabs.
 */
export function ServicesSubNav() {
  const pathname = usePathname();

  return (
    <nav className="services-subnav" aria-label="Services views">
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

export interface ServicesPageHeaderProps {
  title?: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** Shared page head (title, subtitle, primary action) + the common inner menu. */
export function ServicesPageHeader({
  title = "Services & Pricing",
  subtitle = "Create, organize and manage salon services, pricing, duration and staff assignment.",
  actionLabel = "Add Service",
  onAction,
}: ServicesPageHeaderProps) {
  return (
    <>
      <section className="services-page-head">
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        {onAction && (
          <div className="services-head-actions">
            <button type="button" className="services-primary" onClick={onAction}>
              <span aria-hidden="true">＋</span> {actionLabel}
            </button>
          </div>
        )}
      </section>
      <ServicesSubNav />
    </>
  );
}
