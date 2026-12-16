"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  Users,
  UserCheck,
  Gift,
  Calendar,
  Heart,
  Search,
  Plus,
  Download,
  Filter,
  ChevronDown,
} from "lucide-react";
import "../../styles/customers-header.css";

export type CustomersSubNavTab =
  | "All Customers"
  | "Segments"
  | "Loyalty & Rewards"
  | "Birthday & Reminders";

const SUB_NAV_TABS: Array<{
  label: CustomersSubNavTab;
  icon: typeof Users;
  href: string;
}> = [
  { label: "All Customers", icon: Users, href: "/customers" },
  { label: "Segments", icon: UserCheck, href: "/customers/segments" },
  { label: "Loyalty & Rewards", icon: Gift, href: "/customers/loyalty" },
  { label: "Birthday & Reminders", icon: Calendar, href: "/customers/birthdays" },
];

export function CustomersSubNav() {
  const pathname = usePathname();

  return (
    <nav className="customers-subnav" aria-label="Customer views">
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

export interface CustomersPageHeaderProps {
  /** Page heading. Defaults to the shared Customers title. */
  title?: string;
  /** Page sub-heading. Defaults to the shared Customers subtitle. */
  subtitle?: string;
  /** Opens the new-customer editor on the current page. */
  onNewCustomer: () => void;
  /** Exports the current view to CSV. */
  onExport: () => void;
  /** Callback when search query changes. */
  onSearchChange: (query: string) => void;
  /** Current search query value. */
  searchQuery: string;
  /** Callback when status filter changes. */
  onStatusFilterChange: (status: string) => void;
  /** Current status filter value. */
  statusFilter: string;
  /** Callback when gender filter changes. */
  onGenderFilterChange: (gender: string) => void;
  /** Current gender filter value. */
  genderFilter: string;
  /** Callback when city filter changes. */
  onCityFilterChange: (city: string) => void;
  /** Current city filter value. */
  cityFilter: string;
  /** Available cities for the city filter. */
  cities: string[];
  /** Callback when source filter changes. */
  onSourceFilterChange: (source: string) => void;
  /** Current source filter value. */
  sourceFilter: string;
}

/**
 * Shared header for every Customers view: title + action buttons on top,
 * search + filters toolbar below, then the sub nav tabs.
 * Each page wires the buttons/inputs to its own handlers.
 */
export function CustomersPageHeader({
  title = "All Customers",
  subtitle = "Manage customer profiles, visits, spend & loyalty.",
  onNewCustomer,
  onExport,
  onSearchChange,
  searchQuery,
  onStatusFilterChange,
  statusFilter,
  onGenderFilterChange,
  genderFilter,
  onCityFilterChange,
  cityFilter,
  cities,
  onSourceFilterChange,
  sourceFilter,
}: CustomersPageHeaderProps) {
  const statusOptions = ["All Status", "Active", "Inactive", "VIP", "New"];
  const genderOptions = ["All Gender", "Male", "Female", "Other"];
  const sourceOptions = ["All Sources", "Walk-in", "Referral", "Online", "Social Media", "Other"];

  return (
    <>
      <section className="customers-page-head">
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        <div className="customers-head-actions">
          <button type="button" className="customers-primary" onClick={onNewCustomer}>
            <Plus className="size-4" aria-hidden="true" /> Add Customer
          </button>
          <button type="button" onClick={onExport}>
            <Download className="size-4" aria-hidden="true" /> Export
          </button>
        </div>
      </section>

      <div className="customers-toolbar">
        <label className="customers-search">
          <Search className="size-4" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by name, phone, email, city, tags..."
            aria-label="Search customers"
          />
        </label>
        <div className="customers-filters">
          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="All Status">All Status</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="VIP">VIP</option>
            <option value="New">New</option>
          </select>
          <select
            value={genderFilter}
            onChange={(e) => onGenderFilterChange(e.target.value)}
            aria-label="Filter by gender"
          >
            <option value="All Gender">All Gender</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>
          <select
            value={cityFilter}
            onChange={(e) => onCityFilterChange(e.target.value)}
            aria-label="Filter by city"
          >
            <option value="All Cities">All Cities</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => onSourceFilterChange(e.target.value)}
            aria-label="Filter by source"
          >
            <option value="All Sources">All Sources</option>
            <option value="Walk-in">Walk-in</option>
            <option value="Referral">Referral</option>
            <option value="Online">Online</option>
            <option value="Social Media">Social Media</option>
            <option value="Other">Other</option>
          </select>
        </div>
      </div>

      <CustomersSubNav />
    </>
  );
}