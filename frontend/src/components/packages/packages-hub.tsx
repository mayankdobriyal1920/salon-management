"use client";

import { usePathname, useRouter } from "next/navigation";
import { BadgePercent, Layers } from "lucide-react";
import PackagesPage from "./packages-page";
import OffersView from "./offers-view";

/**
 * "Packages & Offers" hub: an in-page tab switcher over the two real routes
 * /packages (sellable service packages) and /packages/offers (promotional
 * offers). The active tab follows the URL, so both tabs are deep-linkable.
 */
export function PackagesHub() {
  const pathname = usePathname() || "/packages";
  const router = useRouter();
  const offersActive = pathname.startsWith("/packages/offers");

  return (
    <>
      <nav className="pk-tabs" role="tablist" aria-label="Packages and offers">
        <button
          type="button"
          role="tab"
          aria-selected={!offersActive}
          className={offersActive ? "" : "active"}
          onClick={() => router.push("/packages")}
        >
          <Layers aria-hidden="true" /> Packages
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={offersActive}
          className={offersActive ? "active" : ""}
          onClick={() => router.push("/packages/offers")}
        >
          <BadgePercent aria-hidden="true" /> Offers
        </button>
      </nav>
      {offersActive ? <OffersView /> : <PackagesPage />}
    </>
  );
}

export default PackagesHub;