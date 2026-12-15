import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  CreditCard,
  Crown,
  Gift,
  LayoutDashboard,
  Megaphone,
  Package,
  Receipt,
  Scissors,
  Settings,
  Users,
  UsersRound,
  Wallet,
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

const ownerNav: NavItem[] = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Live Salon", href: "/live-salon", icon: Activity, statusDot: true },
  { label: "Appointments", href: "/appointments", icon: CalendarDays },
  { label: "Customers", href: "/customers", icon: Users },
  { label: "Services & Pricing", href: "/services", icon: Scissors },
  { label: "Staff & Attendance", href: "/staff", icon: UsersRound },
  {
    label: "Billing (POS)",
    href: "/billing",
    icon: Receipt,
    children: [
      { label: "New Bill (POS)", href: "/billing/new", icon: Receipt },
      { label: "Invoices", href: "/billing/invoices", icon: Receipt },
      {
        label: "Refunds & Adjustments",
        href: "/billing/refunds",
        icon: CreditCard,
      },
      {
        label: "Payment History",
        href: "/billing/payments",
        icon: CreditCard,
      },
    ],
  },
  { label: "Memberships", href: "/memberships", icon: Crown, release: "R2" },
  { label: "Packages & Offers", href: "/packages", icon: Gift, release: "R2" },
  {
    label: "Inventory",
    href: "/inventory",
    icon: Package,
    release: "R2",
    children: [
      { label: "Products", href: "/inventory/products", icon: Package },
      {
        label: "Stock Movement",
        href: "/inventory/stock-movement",
        icon: Activity,
      },
      {
        label: "Purchase Orders",
        href: "/inventory/purchase-orders",
        icon: Receipt,
      },
      { label: "Suppliers", href: "/inventory/suppliers", icon: UsersRound },
      {
        label: "Adjustments",
        href: "/inventory/adjustments",
        icon: Settings,
      },
    ],
  },
  { label: "Expenses & Payments", href: "/expenses", icon: Wallet },
  { label: "Reports & Analytics", href: "/reports", icon: BarChart3 },
  {
    label: "Marketing & Communication",
    href: "/marketing",
    icon: Megaphone,
    release: "R2",
  },
  {
    label: "Online Booking",
    href: "/online-booking",
    icon: CalendarCheck,
    release: "R2",
  },
  { label: "Settings", href: "/settings", icon: Settings },
  { label: "Subscription", href: "/subscription", icon: Crown },
];

const receptionistNav: NavItem[] = [
  { label: "Live Salon", href: "/live-salon", icon: Activity, statusDot: true },
  { label: "Appointments", href: "/appointments", icon: CalendarDays },
  { label: "Customers", href: "/customers", icon: Users },
  {
    label: "Billing (POS)",
    href: "/billing",
    icon: Receipt,
    children: [
      { label: "New Bill (POS)", href: "/billing/new", icon: Receipt },
      { label: "Invoices", href: "/billing/invoices", icon: Receipt },
      {
        label: "Payment History",
        href: "/billing/payments",
        icon: CreditCard,
      },
    ],
  },
  { label: "Cash Register", href: "/register", icon: Wallet },
];

const staffNav: NavItem[] = [
  { label: "My Day", href: "/staff/my-day", icon: CalendarDays },
  { label: "Attendance", href: "/staff/attendance", icon: Activity },
  { label: "Earnings", href: "/staff/earnings", icon: Wallet },
  { label: "Profile", href: "/staff/profile", icon: Users },
];

const customerNav: NavItem[] = [
  { label: "Book", href: "/book", icon: CalendarCheck },
  { label: "My Bookings", href: "/bookings", icon: CalendarDays },
  { label: "Packages", href: "/bookings/packages", icon: Gift, release: "R2" },
  { label: "Profile", href: "/profile", icon: Users },
];

const superAdminNav: NavItem[] = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard },
  { label: "Salons", href: "/admin/salons", icon: UsersRound },
  { label: "Plans", href: "/admin/plans", icon: Crown },
  { label: "Subscriptions", href: "/admin/subscriptions", icon: CreditCard },
  { label: "Support", href: "/admin/support", icon: Activity },
  { label: "Audit", href: "/admin/audit", icon: Receipt },
  { label: "System Health", href: "/admin/system-health", icon: BarChart3 },
  { label: "Feature Flags", href: "/admin/feature-flags", icon: Settings },
];

export const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  owner: ownerNav,
  manager: ownerNav,
  receptionist: receptionistNav,
  staff: staffNav,
  customer: customerNav,
  superAdmin: superAdminNav,
};

const mobileNav: Record<Role, NavItem[]> = {
  owner: [ownerNav[0], ownerNav[1], ownerNav[2], ownerNav[6]],
  manager: [ownerNav[0], ownerNav[1], ownerNav[2], ownerNav[6]],
  receptionist: [receptionistNav[0], receptionistNav[1], receptionistNav[2], receptionistNav[3]],
  staff: staffNav,
  customer: customerNav,
  superAdmin: superAdminNav.slice(0, 4),
};

export function getMobileNav(role: Role): NavItem[] {
  return mobileNav[role];
}

export function isExactActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href;
}

export function isBranchActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname.startsWith(`${href}/`);
}
