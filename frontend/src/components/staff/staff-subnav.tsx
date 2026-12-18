"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarCheck,
  CalendarDays,
  FileText,
  HandCoins,
  LayoutDashboard,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import "../../styles/staff-header.css";

export type StaffSubNavTab =
  | "Overview"
  | "Staff List"
  | "Attendance"
  | "Shift & Roster"
  | "Roles & Permissions"
  | "Commission & Incentives"
  | "Performance"
  | "Documents";

const SUB_NAV_TABS: Array<{
  label: StaffSubNavTab;
  icon: LucideIcon;
  href: string;
}> = [
  { label: "Overview", icon: LayoutDashboard, href: "/staff" },
  { label: "Staff List", icon: Users, href: "/staff/list" },
  { label: "Attendance", icon: CalendarDays, href: "/staff/attendance" },
  { label: "Shift & Roster", icon: CalendarCheck, href: "/staff/roster" },
  { label: "Roles & Permissions", icon: ShieldCheck, href: "/staff/roles" },
  { label: "Commission & Incentives", icon: HandCoins, href: "/staff/commission" },
  { label: "Performance", icon: BarChart3, href: "/staff/performancea" },
  { label: "Documents", icon: FileText, href: "/staff/documents" },
];

/** Shared inner menu for every Staff & Attendance view. */
export function StaffSubNav() {
  const pathname = usePathname();

  return (
    <nav className="staff-subnav" aria-label="Staff views">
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

export interface StaffPageHeaderProps {
  title?: string;
  subtitle?: string;
  actions?: Array<{ label: string; icon?: LucideIcon; primary?: boolean; onClick: () => void }>;
}

/** Shared page head (title, subtitle, actions) + the common staff inner menu. */
export function StaffPageHeader({
  title = "Staff & Attendance",
  subtitle = "Manage staff, shifts, attendance, roles, commissions and performance.",
  actions = [],
}: StaffPageHeaderProps) {
  return (
    <>
      <section className="staff-page-head">
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        <div className="staff-head-actions">
          {actions.map(({ label, icon: Icon, primary, onClick }) => (
            <button
              key={label}
              type="button"
              className={primary ? "staff-primary" : ""}
              onClick={onClick}
            >
              {Icon && <Icon className="size-4" aria-hidden="true" />}
              {label}
            </button>
          ))}
        </div>
      </section>
      <StaffSubNav />
    </>
  );
}
