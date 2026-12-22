"use client";

import { useMemo, useState } from "react";
import {
  BadgePercent,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Copy,
  Gift,
  Pencil,
  Search,
  Sparkles,
  Star,
  Trash2,
  UserRound,
  Eye,
  type LucideIcon,
} from "lucide-react";
import type { OfferDashboardItem, OfferStatus, OfferType } from "./offer-types";
import "../../styles/offers-dashboard.css";

const OFFER_TYPES: OfferType[] = [
  "Discount",
  "Combo",
  "Seasonal",
  "Festive",
  "New Customer",
  "Loyalty",
];
const OFFER_STATUSES: OfferStatus[] = ["Active", "Scheduled", "Expired", "Draft"];
const PAGE_SIZES = [5, 10, 20];
const FEATURED_ICONS: Record<OfferType, LucideIcon> = {
  Discount: BadgePercent,
  Combo: Sparkles,
  Seasonal: CalendarDays,
  Festive: Gift,
  "New Customer": UserRound,
  Loyalty: Star,
};

function dateLabel(date: string): string {
  if (!date) return "—";
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function money(value: number): string {
  return `₹${value.toLocaleString("en-IN")}`;
}

export default function OffersDashboard({
  offers,
  onView,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  offers: OfferDashboardItem[];
  onView: (id: string) => void;
  onEdit: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [query, setQuery] = useState("");
  // Empty date bounds = "any date" (no filtering) until the user picks a range.
  const [from, setFrom] = useState("");
  const [through, setThrough] = useState("");
  const [dateDraft, setDateDraft] = useState({ from: "", through: "" });
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [dateRangeError, setDateRangeError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return offers.filter((offer) =>
      (!typeFilter || offer.offerType === typeFilter) &&
      (!statusFilter || offer.status === statusFilter) &&
      (!from || offer.startDate >= from) &&
      (!through || offer.startDate <= through) &&
      (!search ||
        `${offer.code} ${offer.name} ${offer.offerType} ${offer.offerValue}`
          .toLowerCase()
          .includes(search)),
    );
  }, [offers, typeFilter, statusFilter, from, through, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageOffers = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const featured = offers.filter((offer) => offer.featured).slice(0, 4);
  const allPageSelected =
    pageOffers.length > 0 && pageOffers.every((offer) => selected.has(offer.id));

  function updateSelection(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function togglePageSelection(checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      for (const offer of pageOffers) {
        if (checked) next.add(offer.id);
        else next.delete(offer.id);
      }
      return next;
    });
  }

  return (
    <div className="of-dashboard">
      <section className="of-featured" aria-label="Featured offers">
        {featured.map((offer, index) => {
          const Icon = FEATURED_ICONS[offer.offerType];
          return (
            <button
              className={`of-feature of-feature-${index + 1}`}
              key={offer.id}
              type="button"
              onClick={() => onView(offer.id)}
              aria-label={`${offer.offerType} offer ${offer.status} ${offer.name} ${offer.offerValue} Valid till ${dateLabel(offer.endDate)}`}
            >
              <span className="of-feature-art" aria-hidden="true">
                <Icon />
              </span>
              <span className="of-feature-copy">
                <span className="of-feature-meta">
                  <span>{offer.offerType} Offer</span>
                  <span className={`of-status ${offer.status.toLowerCase()}`}>{offer.status}</span>
                </span>
                <strong>{offer.name}</strong>
                <span className="of-feature-value">{offer.offerValue}</span>
                <span className="of-feature-validity">
                  <CalendarDays aria-hidden="true" />
                  Valid till {dateLabel(offer.endDate)}
                </span>
              </span>
            </button>
          );
        })}
      </section>

      <section className="of-list-panel" aria-labelledby="of-list-title">
        <div className="of-list-head">
          <h2 id="of-list-title">Offers List ({offers.length})</h2>
          <div className="of-filters">
            <select
              aria-label="Offer type"
              value={typeFilter}
              onChange={(event) => {
                setTypeFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All Offer Types</option>
              {OFFER_TYPES.map((type) => <option key={type}>{type}</option>)}
            </select>
            <select
              aria-label="Offer status"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All Status</option>
              {OFFER_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
            <div className="of-date-filter">
              <button
                className="of-date-button"
                type="button"
                aria-expanded={datePickerOpen}
                onClick={() => {
                  setDateDraft({ from, through });
                  setDatePickerOpen((open) => !open);
                }}
              >
                <CalendarDays aria-hidden="true" />
                <span>{from && through ? `${dateLabel(from)} – ${dateLabel(through)}` : "Any date"}</span>
                <ChevronRight className="of-date-chevron" aria-hidden="true" />
              </button>
              {datePickerOpen && (
                <form
                  className="of-date-popover"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (
                      dateDraft.from && dateDraft.through &&
                      dateDraft.from > dateDraft.through
                    ) {
                      setDateRangeError("Choose an end date on or after the start date.");
                      return;
                    }
                    setFrom(dateDraft.from);
                    setThrough(dateDraft.through);
                    setPage(1);
                    setDateRangeError(null);
                    setDatePickerOpen(false);
                  }}
                >
                  <label>
                    From
                    <input
                      type="date"
                      value={dateDraft.from}
                      onChange={(event) => {
                        setDateRangeError(null);
                        setDateDraft((draft) => ({ ...draft, from: event.target.value }))
                      }}
                    />
                  </label>
                  <label>
                    Through
                    <input
                      type="date"
                      value={dateDraft.through}
                      onChange={(event) => {
                        setDateRangeError(null);
                        setDateDraft((draft) => ({ ...draft, through: event.target.value }))
                      }}
                    />
                  </label>
                  <small className="of-date-hint">Leave both empty to show offers from any date.</small>
                  <button className="of-date-apply" type="submit">Apply</button>
                  {dateRangeError && <p className="of-date-error" role="alert">{dateRangeError}</p>}
                </form>
              )}
            </div>
            <label className="of-search">
              <Search aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
                placeholder="Search offers"
                aria-label="Search offers"
              />
            </label>
          </div>
        </div>

        <div className="of-table-wrap">
          <table className="of-table" aria-label="Offers list">
            <thead>
              <tr>
                <th className="of-check-cell">
                  <input
                    type="checkbox"
                    aria-label="Select all offers on this page"
                    checked={allPageSelected}
                    onChange={(event) => togglePageSelection(event.target.checked)}
                  />
                </th>
                <th>Code</th>
                <th>Offer Name</th>
                <th>Type</th>
                <th>Offer</th>
                <th>Validity</th>
                <th>Redemptions</th>
                <th>Revenue (₹)</th>
                <th>Status</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {pageOffers.map((offer) => (
                <tr key={offer.id}>
                  <td className="of-check-cell">
                    <input
                      type="checkbox"
                      aria-label={`Select ${offer.code}`}
                      checked={selected.has(offer.id)}
                      onChange={(event) => updateSelection(offer.id, event.target.checked)}
                    />
                  </td>
                  <td className="of-code">{offer.code}</td>
                  <td className="of-name">{offer.name}</td>
                  <td>
                    <span className={`of-type type-${offer.offerType.toLowerCase().replaceAll(" ", "-")}`}>
                      {offer.offerType}
                    </span>
                  </td>
                  <td className="of-value">{offer.offerValue}</td>
                  <td className="of-validity">
                    {dateLabel(offer.startDate)} – {dateLabel(offer.endDate)}
                  </td>
                  <td>{offer.redemptions.toLocaleString("en-IN")}</td>
                  <td className="of-revenue">{money(offer.revenue)}</td>
                  <td><span className={`of-status ${offer.status.toLowerCase()}`}>{offer.status}</span></td>
                  <td>
                    <div className="of-row-actions">
                      <button type="button" aria-label={`View offer ${offer.code}`} onClick={() => onView(offer.id)}>
                        <Eye aria-hidden="true" />
                      </button>
                      <button type="button" aria-label={`Edit offer ${offer.code}`} onClick={() => onEdit(offer.id)}>
                        <Pencil aria-hidden="true" />
                      </button>
                      <button type="button" aria-label={`Duplicate offer ${offer.code}`} onClick={() => onDuplicate(offer.id)}>
                        <Copy aria-hidden="true" />
                      </button>
                      <button type="button" aria-label={`Delete offer ${offer.code}`} onClick={() => onDelete(offer.id)}>
                        <Trash2 aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {pageOffers.length === 0 && (
                <tr>
                  <td className="of-empty" colSpan={10}>No offers match these filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <footer className="of-footer">
          <span>
            Showing {filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} –{" "}
            {Math.min(currentPage * pageSize, filtered.length)} of {filtered.length} offers
            {selected.size > 0 && <span className="of-selected"> · {selected.size} selected</span>}
          </span>
          <div className="of-pages">
            <button
              type="button"
              aria-label="Previous offers"
              disabled={currentPage === 1}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
              <button
                type="button"
                key={pageNumber}
                className={pageNumber === currentPage ? "active" : ""}
                onClick={() => setPage(pageNumber)}
              >
                {pageNumber}
              </button>
            ))}
            <button
              type="button"
              aria-label="Next offers"
              disabled={currentPage === totalPages}
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
          <label className="of-page-size">
            Rows per page:
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
            >
              {PAGE_SIZES.map((size) => <option key={size}>{size}</option>)}
            </select>
          </label>
        </footer>
      </section>
    </div>
  );
}
