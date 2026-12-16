"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Ban,
  Calendar,
  CalendarDays,
  Hourglass,
  List,
} from "lucide-react";

export type AppointmentsSubNavTab =
  | "Calendar"
  | "List View"
  | "Waiting List"
  | "No-Show & Cancellations";

const SUB_NAV_TABS: Array<{
  label: AppointmentsSubNavTab;
  icon: typeof Calendar;
  href: string;
}> = [
  { label: "Calendar", icon: CalendarDays, href: "/appointments" },
  { label: "List View", icon: List, href: "/appointments/list" },
  { label: "Waiting List", icon: Hourglass, href: "/appointments/waitinglist" },
  { label: "No-Show & Cancellations", icon: Ban, href: "/appointments/noshowanddecline" },
];

export function AppointmentsSubNav() {
  const pathname = usePathname();

  return (
    <nav
      className="appointments-subnav"
      aria-label="Appointments views"
    >
      {SUB_NAV_TABS.map(({ label, icon: Icon, href }) => (
        <Link
          key={label}
          href={href}
          className={`${pathname === href ? "active" : ""}`}
          aria-current={pathname === href ? "page" : undefined}
        >
          <Icon className="size-4" aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}