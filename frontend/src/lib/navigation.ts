import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  CalendarDays,
  Gift,
  LayoutDashboard,
  Package,
  Receipt,
  Scissors,
  Settings,
  Users,
  UsersRound,
  Wallet,
  Clock,
} from "lucide-react";

export type Role =
  | "owner"
  | "manager"
  | "receptionist"
  | "staff"
  | "customer"
  | "superAdmin";

export type Release = "R1" | "R2" | "R3";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  release?: Release;
  statusDot?: boolean;
  children?: NavItem[];
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  manager: "Branch Manager",
  receptionist: "Receptionist",
  staff: "Staff",
  customer: "Customer",
  superAdmin: "Super Admin",
};

/**
 * Maps a backend `users.role` value (DB check: owner | admin | receptionist |
 * staff | super_admin) onto the frontend Role used for nav + labels.
 */
export function toNavRole(apiRole: string): Role {
  switch (apiRole) {
    case "owner":
      return "owner";
    case "admin":
      return "manager";
    case "receptionist":
      return "receptionist";
    case "staff":
      return "staff";
    case "super_admin":
      return "superAdmin";
    default:
      return "owner";
  }
}

const ownerNav: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Appointments", href: "/appointments", icon: CalendarDays },
  { label: "Queue", href: "/queue", icon: Clock },
  { label: "Customers", href: "/customers", icon: Users },
  { label: "Services & Pricing", href: "/services", icon: Scissors },
  { label: "Staff & Attendance", href: "/staff", icon: UsersRound },
  { label: "Billing", href: "/billing/new", icon: Receipt },
  { label: "Packages & Offers", href: "/packages", icon: Gift },
  {
    label: "Inventory",
    href: "/inventory",
    icon: Package,
    children: [
      { label: "Products", href: "/inventory/products", icon: Package },
      {
        label: "Purchase Orders",
        href: "/inventory/purchase-orders",
        icon: Receipt,
      },
      { label: "Suppliers", href: "/inventory/suppliers", icon: UsersRound },
    ],
  },
  { label: "Expenses & Payments", href: "/expenses", icon: Wallet },
  { label: "Reports & Analytics", href: "/reports", icon: BarChart3 },
  { label: "Settings", href: "/settings", icon: Settings },
];

// Only screens backed by real pages/APIs are listed.
const receptionistNav: NavItem[] = [
  { label: "Appointments", href: "/appointments", icon: CalendarDays },
  { label: "Customers", href: "/customers", icon: Users },
  { label: "Billing", href: "/billing/new", icon: Receipt },
];

const staffNav: NavItem[] = [
  { label: "Attendance", href: "/staff/attendance", icon: CalendarDays },
];

const customerNav: NavItem[] = [];
const superAdminNav: NavItem[] = [];

export const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  owner: ownerNav,
  manager: ownerNav,
  receptionist: receptionistNav,
  staff: staffNav,
  customer: customerNav,
  superAdmin: superAdminNav,
};

export function isExactActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href;
}

export function isBranchActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname.startsWith(`${href}/`);
}
