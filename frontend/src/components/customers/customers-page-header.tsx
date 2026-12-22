"use client";

import { Download, Search } from "lucide-react";
import "../../styles/customers-header.css";

export interface CustomersPageHeaderProps {
  /** Page heading. Defaults to the shared Customers title. */
  title?: string;
  /** Page sub-heading. Defaults to the shared Customers subtitle. */
  subtitle?: string;
  /** Exports the current view to CSV. */
  onExport: () => void;
  /** Callback when search query changes. */
  onSearchChange: (query: string) => void;
  /** Current search query value. */
  searchQuery: string;
  /** Callback when gender filter changes. */
  onGenderFilterChange: (gender: string) => void;
  /** Current gender filter value. */
  genderFilter: string;
  /** Available gender values for the filter. */
  genders: string[];
}

/**
 * Header for the All Customers page: title + export on top, search and the
 * gender filter below. Customers are created automatically from appointment
 * bookings (phone lookup), so there is no add/edit form here.
 */
export function CustomersPageHeader({
  title = "All Customers",
  subtitle = "Everyone who has booked an appointment, with visits, spend and history.",
  onExport,
  onSearchChange,
  searchQuery,
  onGenderFilterChange,
  genderFilter,
  genders,
}: CustomersPageHeaderProps) {
  return (
    <>
      <section className="customers-page-head">
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        <div className="customers-head-actions">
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
            placeholder="Search by name, phone or email..."
            aria-label="Search customers"
          />
        </label>
        <div className="customers-filters">
          <select
            value={genderFilter}
            onChange={(e) => onGenderFilterChange(e.target.value)}
            aria-label="Filter by gender"
          >
            <option value="All Gender">All Gender</option>
            {genders.map((gender) => (
              <option key={gender} value={gender}>{gender}</option>
            ))}
          </select>
        </div>
      </div>
    </>
  );
}