"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Users,
  CreditCard,
  UsersRound,
  Scissors,
  Crown,
  Package,
  BarChart3,
  Wallet,
  Settings,
  IndianRupee,
  CalendarCheck,
  Users as UsersIcon,
  Scissors as ScissorsIcon,
  Bell,
  ChevronDown,
  Menu,
  Search,
  CircleHelp,
  IndianRupee as RupeeIcon,
  Calendar as CalendarIcon,
  Users as UsersIcon2,
  Scissors as ScissorsIcon2,
  Home,
  Activity,
  Receipt,
  Package as PackageIcon,
  BarChart3 as BarChartIcon,
  Wallet as WalletIcon,
  Settings as SettingsIcon,
  Crown as CrownIcon,
  Package as PackageIcon2,
  LogOut,
  User,
  ChevronRight,
  LogIn,
  LayoutDashboard,
  ShieldCheck,
} from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { NAV_BY_ROLE, type Role } from "@/lib/navigation";
import "../../styles/dashboard.css";

const NAV_ITEMS = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Live Salon", href: "/live-salon", icon: Activity, live: true },
  { label: "Appointments", href: "/appointments", icon: CalendarDays },
  { label: "Billing (POS)", href: "/billing", icon: Receipt },
  { label: "Customers", href: "/customers", icon: UsersIcon2 },
  { label: "Services & Pricing", href: "/services", icon: ScissorsIcon2 },
  { label: "Staff & Attendance", href: "/staff", icon: UsersRound },
  { label: "Inventory", href: "/inventory", icon: PackageIcon },
  { label: "Expenses", href: "/expenses", icon: WalletIcon },
  { label: "Reports & Analytics", href: "/reports", icon: BarChartIcon },
  { label: "Memberships", href: "/memberships", icon: CrownIcon, r2: true },
  { label: "Settings", href: "/settings", icon: SettingsIcon },
];

const QUICK_ACTIONS = [
  { label: "New Bill (POS)", icon: Receipt, primary: true, href: "/billing/new" },
  { label: "Add Appointment", icon: CalendarPlus, href: "/appointments/new" },
  { label: "Add Customer", icon: UsersIcon, href: "/customers/new" },
  { label: "Walk-in", icon: UsersIcon, href: "/walkin" },
  { label: "Add Service", icon: ScissorsIcon, href: "/services/new" },
  { label: "Add Staff", icon: UserPlus, href: "/staff/new" },
];

// Simple placeholder icons
function CalendarPlus({ ...props }: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <line x1="12" y1="14" x2="12" y2="18" />
      <line x1="9" y1="17" x2="15" y2="17" />
    </svg>
  );
}

function UserPlus({ ...props }: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <line x1="19" y1="8" x2="19" y2="14" />
      <line x1="22" y1="11" x2="15" y2="11" />
    </svg>
  );
}

const TODAYS_APPOINTMENTS = [
  { time: "10:00 AM", customer: "Rohit Verma", service: "Haircut + Beard Trim", staff: "Aman", status: "In Service" },
  { time: "10:30 AM", customer: "Priya Sharma", service: "Hair Colour", staff: "Neha", status: "In Service" },
  { time: "11:00 AM", customer: "Vikas Jain", service: "Haircut", staff: "Raj", status: "Waiting" },
  { time: "11:30 AM", customer: "Sneha Gupta", service: "Facial", staff: "Pooja", status: "Confirmed" },
  { time: "12:00 PM", customer: "Karan Mehta", service: "Hair Spa", staff: "Aman", status: "Confirmed" },
];

const RECENT_BILLS = [
  { no: "SD-1028", customer: "Anjali Singh", amount: "₹800", payment: "UPI", time: "11:42 AM" },
  { no: "SD-1027", customer: "Karan Mehta", amount: "₹350", payment: "Cash", time: "11:20 AM" },
  { no: "SD-1026", customer: "Vikas Jain", amount: "₹1,200", payment: "Card", time: "10:55 AM" },
  { no: "SD-1025", customer: "Rohit Verma", amount: "₹350", payment: "UPI", time: "10:30 AM" },
  { no: "SD-1024", customer: "Priya Sharma", amount: "₹2,200", payment: "Card", time: "10:05 AM" },
];

const LIVE_SALON = [
  { label: "Waiting", count: 3, color: "yellow", icon: UsersIcon },
  { label: "In Service", count: 4, color: "lavender", icon: ScissorsIcon },
  { label: "Ready to Bill", count: 2, color: "blue", icon: Receipt },
  { label: "Completed", count: 18, color: "mint", icon: ShieldCheck },
];

const STAFF_ATTENDANCE = [
  { name: "Aman", role: "Stylist", shift: "9:00 AM - 6:00 PM", status: "In", time: "09:55 AM" },
  { name: "Neha", role: "Colourist", shift: "9:00 AM - 6:00 PM", status: "In", time: "09:50 AM" },
  { name: "Raj", role: "Stylist", shift: "10:00 AM - 7:00 PM", status: "Late", time: "10:12 AM" },
  { name: "Pooja", role: "Therapist", shift: "9:00 AM - 6:00 PM", status: "In", time: "09:52 AM" },
];

function DashboardPage() {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [role, setRole] = useState<Role>("owner");
  const [pathname, setPathname] = useState("/");
  const [date, setDate] = useState("2026-12-15");
  const [notifications, setNotifications] = useState(1);

  return (
    <div className="dashboard-layout">
      {/* Sidebar */}
      <aside className="dashboard-aside" aria-label="Main navigation">
        <div className="flex h-16 shrink-0 items-center justify-center border-b border-border-soft">
          <Logo width={48} height={48} />
        </div>

        <nav className="dashboard-nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = item.href === pathname;
            return (
              <button
                key={item.href}
                className={`dashboard-nav ${isActive ? "active" : ""}`}
                onClick={() => {
                  router.push(item.href);
                  setPathname(item.href);
                }}
                aria-current={isActive ? "page" : undefined}
              >
                <item.icon width={20} height={20} aria-hidden="true" />
                {!collapsed && <span>{item.label}</span>}
                {item.live && !collapsed && (
                  <span className="size-2 rounded-full bg-green-500" aria-label="Live" />
                )}
                {item.r2 && !collapsed && (
                  <span className="rounded-pill bg-primary-soft px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                    R2
                  </span>
                )}
              </button>
            );
          })}

          <div className="dashboard-premium">
            <div className="flexrow">
              <span style={{ fontSize: "1.6em" }}>👑</span>
              <div>
                <b>Premium Plan</b>
                <br />
                <small>Valid till 31 Mar 2027</small>
              </div>
            </div>
            <button className="link" style={{ marginTop: "1em", width: "100%", textAlign: "left" }}>
              Manage Subscription →
            </button>
          </div>
        </nav>
      </aside>

      {/* Main content */}
      <main className="dashboard-main">
        {/* Header */}
        <header className="dashboard-header">
          <div className="dashboard-header-left">
            {/* Brand logo + name (no branch selector) */}
            <div className="flex items-center gap-3">
              <Logo width={44} height={44} />
              <div className="hidden sm:block">
                <span className="block truncate text-base font-bold leading-tight text-foreground">
                  SalonDesk
                </span>
                <span className="block truncate text-xs leading-tight text-muted">
                  SALON BUSINESS OPERATING SYSTEM
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Date picker */}
            <button
              className="flex items-center gap-2 rounded-control border border-border bg-surface px-3 py-1.5 text-sm text-foreground hover:bg-primary-soft/60"
            >
              <CalendarDays className="size-4" />
              <span className="hidden lg:inline">Tue, 15 Dec 2026</span>
              <ChevronDown className="size-4 shrink-0 text-muted" />
            </button>

            {/* Notifications */}
            <button
              className="relative flex size-10 items-center justify-center rounded-control text-secondary hover:bg-primary-soft hover:text-primary"
              aria-label="Notifications, 1 unread"
            >
              <Bell className="size-5" />
              <span className="absolute right-2 top-2 flex size-4 items-center justify-center rounded-full bg-error text-[10px] font-bold text-white">
                1
              </span>
            </button>

            {/* Help */}
            <button
              className="hidden size-10 items-center justify-center rounded-control text-secondary hover:bg-primary-soft hover:text-primary sm:flex"
              aria-label="Help"
              title="Help"
            >
              <CircleHelp className="size-5" />
            </button>

            {/* User menu */}
            <div className="flex items-center gap-2">
              <img
                src="/dashboard/dashboard-2.png"
                alt="Amit Sharma"
                className="size-10 shrink-0 rounded-full object-cover"
              />
              <div className="hidden min-w-0 text-left lg:block">
                <span className="block truncate text-sm font-semibold leading-tight text-foreground">
                  Amit Sharma
                </span>
                <span className="block truncate text-xs leading-tight text-muted">
                  Owner
                </span>
              </div>
              <ChevronDown className="hidden size-4 text-muted lg:block" />
            </div>
          </div>
        </header>

        {/* Content */}
        <div className="dashboard-content">
          <div className="dashboard-welcome">
            <h1>Good Morning, Amit! 👋</h1>
            <p>Here&rsquo;s what&rsquo;s happening at your salon today.</p>
          </div>

          {/* Stats */}
          <div className="dashboard-stats">
            <div className="dashboard-stat-card card">
              <div className="dashboard-tileicon">
                <RupeeIcon width={28} height={28} aria-hidden="true" />
              </div>
              <div>
                <div>Today&rsquo;s Revenue</div>
                <div className="dashboard-stat-value">₹18,450</div>
                <b className="dashboard-stat-trend positive">↑ +12% vs yesterday</b>
              </div>
            </div>

            <div className="dashboard-stat-card card">
              <div className="dashboard-tileicon">
                <CalendarCheck width={28} height={28} aria-hidden="true" />
              </div>
              <div>
                <div>Total Appointments</div>
                <div className="dashboard-stat-value">24</div>
                <b className="dashboard-stat-trend positive">↑ +20% vs yesterday</b>
              </div>
            </div>

            <div className="dashboard-stat-card card">
              <div className="dashboard-tileicon">
                <UsersIcon2 width={28} height={28} aria-hidden="true" />
              </div>
              <div>
                <div>Walk-ins</div>
                <div className="dashboard-stat-value">9</div>
                <b className="dashboard-stat-trend positive">↑ +13% vs yesterday</b>
              </div>
            </div>

            <div className="dashboard-stat-card card">
              <div className="dashboard-tileicon">
                <ScissorsIcon width={28} height={28} aria-hidden="true" />
              </div>
              <div>
                <div>Services Completed</div>
                <div className="dashboard-stat-value">18</div>
                <b className="dashboard-stat-trend positive">↑ +10% vs yesterday</b>
              </div>
            </div>
          </div>

          {/* Split: Live Salon + Revenue Trend */}
          <div className="dashboard-split">
            {/* Live Salon */}
            <section className="dashboard-card">
              <div className="dashboard-spread">
                <div className="dashboard-section-title">
                  <Activity width={20} height={20} aria-hidden="true" />
                  Live Salon
                  <span className="dashboard-pill live">● Salon Open</span>
                </div>
                <button className="dashboard-link" onClick={() => router.push("/live-salon")}>
                  View Full Activity →
                </button>
              </div>
              <div className="dashboard-live-grid">
                {LIVE_SALON.map((item) => (
                  <div key={item.label} className={`dashboard-live-item ${item.color}`}>
                    <item.icon width={28} height={28} aria-hidden="true" />
                    <b style={{ fontSize: "0.9em" }}>{item.label}</b>
                    <strong>{item.count}</strong>
                  </div>
                ))}
              </div>
            </section>

            {/* Revenue Trend */}
            <section className="dashboard-card">
              <div className="dashboard-spread">
                <div className="dashboard-section-title">
                  <BarChart3 width={20} height={20} aria-hidden="true" />
                  Revenue Trend
                </div>
                <select className="dashboard-outline-select">
                  <option>Last 7 Days</option>
                  <option>Last 30 Days</option>
                </select>
              </div>
              <div className="dashboard-value">
                ₹1,24,600 <span className="dashboard-pill mint" style={{ fontSize: "0.45em" }}>↑ +16%</span>
              </div>
              <div style={{ height: 100, width: "100%" }}>
                <svg viewBox="0 0 540 100" width="100%" style={{ display: "block" }}>
                  <defs>
                    <linearGradient id="g" x2="0" y2="1">
                      <stop stopColor="#c47cf0" stopOpacity=".55" />
                      <stop offset="1" stopColor="#f4e7ff" stopOpacity=".15" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M18 52 L102 46 L185 50 L268 39 L352 29 L436 16 L478 14 L520 2 V77 H18Z"
                    fill="url(#g)"
                  />
                  <path
                    d="M18 52 L102 46 L185 50 L268 39 L352 29 L436 16 L478 14 L520 2"
                    fill="none"
                    stroke="#8800df"
                    strokeWidth="2.4"
                  />
                  {[
                    { x: 18, y: 52, label: "9 Dec" },
                    { x: 102, y: 46, label: "10 Dec" },
                    { x: 185, y: 50, label: "11 Dec" },
                    { x: 268, y: 39, label: "12 Dec" },
                    { x: 352, y: 29, label: "13 Dec" },
                    { x: 436, y: 16, label: "14 Dec" },
                    { x: 520, y: 2, label: "15 Dec" },
                  ].map((p) => (
                    <g key={p.x}>
                      <circle cx={p.x} cy={p.y} r={4} fill="white" stroke="#8800df" strokeWidth="2" />
                      <text x={p.x} y="96" textAnchor="middle" fontSize="12" fill="#49415c">{p.label}</text>
                    </g>
                  ))}
                </svg>
              </div>
            </section>
          </div>

          {/* Second split: Today's Appointments + Revenue Trend (empty placeholder) */}
          <div className="dashboard-split" style={{ gridTemplateColumns: "1.24fr 1fr" }}>
            {/* Today's Appointments */}
            <section className="dashboard-card">
              <div className="dashboard-spread">
                <div className="dashboard-section-title">
                  <CalendarDays width={20} height={20} aria-hidden="true" />
                  Today&rsquo;s Appointments (24)
                </div>
                <button className="dashboard-pill lavender" onClick={() => router.push("/appointments/new")}>
                  ＋ Add Appointment
                </button>
              </div>
              <table className="dashboard-table">
                <tbody>
                  {TODAYS_APPOINTMENTS.map((apt, i) => (
                    <tr key={i}>
                      <td><span className="dashboard-time">{apt.time}</span></td>
                      <td><b>{apt.customer}</b></td>
                      <td>{apt.service}</td>
                      <td><img src="/dashboard/dashboard-3.png" alt="" className="size-7 rounded-full object-cover" />{apt.staff}</td>
                      <td>
                        <span className={`dashboard-pill ${apt.status === "In Service" ? "lavender" : apt.status === "Waiting" ? "yellow" : "mint"}`}>
                          {apt.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button className="dashboard-link" style={{ marginTop: "0.5em" }} onClick={() => router.push("/appointments")}>
                View All Appointments →
              </button>
            </section>

            {/* Recent Bills */}
            <section className="dashboard-card">
              <div className="dashboard-spread">
                <div className="dashboard-section-title">
                  <Receipt width={20} height={20} aria-hidden="true" />
                  Recent Bills
                </div>
                <button className="dashboard-link" onClick={() => router.push("/billing")}>
                  View All Bills →
                </button>
              </div>
              <table className="dashboard-table">
                <tbody>
                  {RECENT_BILLS.map((bill, i) => (
                    <tr key={i}>
                      <td>{bill.no}</td>
                      <td><b>{bill.customer}</b></td>
                      <td>{bill.amount}</td>
                      <td>{bill.payment}</td>
                      <td><span className="dashboard-time">{bill.time}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button className="dashboard-link" style={{ marginTop: "0.5em" }} onClick={() => router.push("/billing")}>
                View All Bills →
              </button>
            </section>
          </div>

          {/* Quick Actions */}
          <div className="dashboard-quick">
            <button className="dashboard-quick-primary" onClick={() => router.push("/billing/new")}>
              <Receipt width={20} height={20} />
              New Bill (POS)
            </button>
            <button onClick={() => router.push("/appointments/new")}>
              <CalendarPlus width={20} height={20} />
              Add Appointment
            </button>
            <button onClick={() => router.push("/customers/new")}>
              <UsersIcon width={20} height={20} />
              Add Customer
            </button>
            <button>
              <UsersIcon width={20} height={20} />
              Walk-in
            </button>
            <button onClick={() => router.push("/services/new")}>
              <ScissorsIcon width={20} height={20} />
              Add Service
            </button>
            <button onClick={() => router.push("/staff/new")}>
              <UserPlus width={20} height={20} />
              Add Staff
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

export default DashboardPage;