"use client";

import type { LucideIcon } from "lucide-react";
import "../../styles/section-tabs.css";

export interface SectionTab {
  key: string;
  label: string;
  icon?: LucideIcon;
  /** Optional trailing count, e.g. "Packages (12)". */
  count?: number;
}

/**
 * Common inner menu for module pages: the in-page tab switcher that sits
 * under the page header (used by Packages & Offers today). Any module can
 * reuse it by passing its tabs.
 */
export function SectionTabs({
  tabs,
  active,
  onChange,
  ariaLabel = "Sections",
}: {
  tabs: SectionTab[];
  active: string;
  onChange: (key: string) => void;
  ariaLabel?: string;
}) {
  return (
    <div className="section-tabs" role="tablist" aria-label={ariaLabel}>
      {tabs.map(({ key, label, icon: Icon, count }) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={active === key}
          className={`section-tab ${active === key ? "active" : ""}`}
          onClick={() => onChange(key)}
        >
          {Icon && <Icon aria-hidden="true" />}
          <span>
            {label}
            {count !== undefined ? ` (${count})` : ""}
          </span>
        </button>
      ))}
    </div>
  );
}

export default SectionTabs;