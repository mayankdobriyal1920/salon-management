"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";
/* eslint-disable @next/next/no-img-element -- offer photos come from R2 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Pencil, Plus, Trash2, X } from "lucide-react";
import OffersDashboard from "./offers-dashboard";
import CreateOfferModal, { type OfferFormRecord } from "./create-offer-modal";
import type {
  ApiOffer,
  OfferAudience,
  OfferDashboardItem,
  OfferFormValues,
} from "./offer-types";
import { apiFetch } from "@/lib/auth-client";
import { useConfirmStore } from "@/store/confirmStore";

const AUDIENCE_LABELS: Record<OfferAudience, string> = {
  all: "All customers",
  new: "New customers",
  existing: "Existing customers",
};

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function dateLabel(date: string): string {
  if (!date) return "—";
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** API row → offers-table dashboard row. */
function toDashboardItem(offer: ApiOffer): OfferDashboardItem {
  return {
    id: offer.id,
    code: offer.code,
    name: offer.name,
    offerType: offer.offerType,
    offerValue: offer.offerValue,
    startDate: offer.startDate,
    endDate: offer.endDate,
    redemptions: offer.redemptions,
    revenue: offer.revenue,
    status: offer.displayStatus,
    featured: offer.featured,
  };
}

/** API row → create/edit modal prefill. */
function toFormRecord(offer: ApiOffer): OfferFormRecord {
  return {
    id: Number(offer.id),
    name: offer.name,
    description: offer.description ?? "",
    category: offer.serviceCategory,
    offerStartDate: offer.startDate,
    offerEndDate: offer.endDate,
    offerValue: offer.offerValue,
    offerDetails: {
      code: offer.code,
      type: offer.offerType,
      serviceCategory: offer.serviceCategory,
      benefitType: offer.benefitType,
      benefitValue: offer.benefitValue,
      applyToAllServices: offer.applyToAllServices,
      redemptionLimit: offer.redemptionLimit,
      perCustomerLimit: offer.perCustomerLimit,
      audience: offer.audience,
      showOnlineBooking: offer.showOnlineBooking,
      showPosBilling: offer.showPosBilling,
      scheduleForLater: offer.scheduleForLater,
    },
    imageUrl: offer.imageUrl,
  };
}

/**
 * Offers tab of the Packages & Offers page — fully wired to
 * /api/v1/offers (list, create, edit, duplicate, delete, view).
 */
function OffersView() {
  const [offers, setOffers] = useState<ApiOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const confirmDialog = useConfirmStore((store) => store.confirm);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ApiOffer | null>(null);
  const [duplicating, setDuplicating] = useState(false);
  const [viewing, setViewing] = useState<ApiOffer | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  // Named function + direct call (same pattern as the packages page): an
  // inline `void (async () => {…})()` gets dropped from the client bundle.
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await apiFetch<{ offers: ApiOffer[] }>("/api/v1/offers");
        if (active) setOffers(data.offers);
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : "Could not load offers.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  // Close the details modal on Escape.
  useEffect(() => {
    if (!viewing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setViewing(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [viewing]);

  /** Retry handler for the load-error state (user-initiated, not an effect). */
  async function retryLoad() {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiFetch<{ offers: ApiOffer[] }>("/api/v1/offers");
      setOffers(data.offers);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load offers.");
    } finally {
      setLoading(false);
    }
  }

  /** Next free OFR-#### code based on the highest numeric suffix in use. */
  const initialCode = useMemo(() => {
    const max = offers.reduce((highest, offer) => {
      const digits = Number(offer.code.replace(/\D/g, ""));
      return Number.isFinite(digits) ? Math.max(highest, digits) : highest;
    }, 0);
    return `OFR-${String(max + 1).padStart(4, "0")}`;
  }, [offers]);

  const dashboardItems = useMemo(() => offers.map(toDashboardItem), [offers]);

  function findOffer(id: string): ApiOffer | null {
    return offers.find((offer) => offer.id === id) ?? null;
  }

  function closeOfferModal() {
    setModalOpen(false);
    setEditing(null);
    setDuplicating(false);
  }

  function openCreate() {
    setEditing(null);
    setDuplicating(false);
    setModalOpen(true);
  }

  function openEdit(offer: ApiOffer) {
    setEditing(offer);
    setDuplicating(false);
    setViewing(null);
    setModalOpen(true);
  }

  function openDuplicate(offer: ApiOffer) {
    setEditing(offer);
    setDuplicating(true);
    setViewing(null);
    setModalOpen(true);
  }

  /** Creates (POST) or updates (PATCH) via multipart, same shape as packages. */
  async function saveOffer(values: OfferFormValues, status: "Active" | "Draft") {
    const details = values.offerDetails;
    const form = new FormData();
    form.set("name", values.name);
    form.set("offerCode", details.code);
    form.set("offerType", details.type);
    form.set("serviceCategory", details.serviceCategory ?? values.category);
    form.set("description", values.description);
    form.set("benefitType", details.benefitType);
    form.set("benefitValue", String(details.benefitValue));
    form.set("applyToAllServices", String(details.applyToAllServices));
    form.set("startDate", values.offerStartDate);
    form.set("endDate", values.offerEndDate);
    form.set(
      "redemptionLimit",
      details.redemptionLimit === null ? "" : String(details.redemptionLimit),
    );
    form.set("perCustomerLimit", String(details.perCustomerLimit));
    form.set("audience", details.audience);
    form.set("showOnlineBooking", String(details.showOnlineBooking));
    form.set("showPosBilling", String(details.showPosBilling));
    form.set("scheduleForLater", String(details.scheduleForLater));
    form.set("status", status === "Draft" ? "draft" : "active");
    if (values.imageFile) form.set("image", values.imageFile);

    if (editing && !duplicating) {
      if (values.removeImage) form.set("removeImage", "true");
      const data = await apiFetch<{ offer: ApiOffer }>(
        `/api/v1/offers/${editing.id}`,
        { method: "PATCH", body: form },
      );
      setOffers((prev) =>
        prev.map((item) => (item.id === data.offer.id ? data.offer : item)),
      );
      showToast(`${values.name} updated.`);
    } else {
      const data = await apiFetch<{ offer: ApiOffer }>("/api/v1/offers", {
        method: "POST",
        body: form,
      });
      setOffers((prev) => [data.offer, ...prev]);
      showToast(`${values.name} ${duplicating ? "duplicated" : "created"}.`);
    }
    closeOfferModal();
  }

  /** Deletes via the global custom confirm popup (never window.confirm). */
  async function handleDelete(offer: ApiOffer) {
    const confirmed = await confirmDialog({
      title: "Delete offer?",
      message: `${offer.name} (${offer.code}) will be permanently removed. This action cannot be undone.`,
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/v1/offers/${offer.id}`, { method: "DELETE" });
      setOffers((prev) => prev.filter((item) => item.id !== offer.id));
      setViewing(null);
      showToast(`${offer.name} deleted.`);
    } catch {
      showToast("Could not delete the offer.");
    }
  }

  const visibility = viewing
    ? [
        viewing.showOnlineBooking && "Online booking",
        viewing.showPosBilling && "POS / billing",
      ].filter(Boolean).join(", ") || "Hidden"
    : "";

  return (
    <div className="packages-page">
      <section className="pk-intro">
        <div>
          <h1>Offers</h1>
          <p>
            Create discount, combo, seasonal, festive and loyalty offers for your
            salon services.
          </p>
        </div>
        <div className="pk-actions">
          <button type="button" className="pk-primary" onClick={openCreate}>
            <Plus aria-hidden="true" /> Create Offer
          </button>
        </div>
      </section>

      {loading ? (
        <SkeletonLoader variant="cards" label="Loading offers" cards={3} />
      ) : loadError ? (
        <p className="pk-nothing">
          {loadError}{" "}
          <button type="button" onClick={() => void retryLoad()}>
            Retry
          </button>
        </p>
      ) : (
        <OffersDashboard
          offers={dashboardItems}
          onView={(id) => {
            const offer = findOffer(id);
            if (offer) setViewing(offer);
          }}
          onEdit={(id) => {
            const offer = findOffer(id);
            if (offer) openEdit(offer);
          }}
          onDuplicate={(id) => {
            const offer = findOffer(id);
            if (offer) openDuplicate(offer);
          }}
          onDelete={(id) => {
            const offer = findOffer(id);
            if (offer) void handleDelete(offer);
          }}
        />
      )}

      {/* Create / edit / duplicate modal ------------------------------------ */}
      {modalOpen && (
        <CreateOfferModal
          record={editing ? toFormRecord(editing) : null}
          initialCode={duplicating ? initialCode : editing?.code ?? initialCode}
          duplicate={duplicating}
          onClose={closeOfferModal}
          onSave={saveOffer}
        />
      )}

      {/* Details (view) modal — reuses the packages modal styles ------------ */}
      {viewing && (
        <div
          className="pk-backdrop"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setViewing(null); }}
        >
          <div className="pk-modal" role="dialog" aria-modal="true" aria-labelledby="of-view-title">
            <header className="pk-modal-head">
              <h2 id="of-view-title">{viewing.name}</h2>
              <button type="button" aria-label="Close" onClick={() => setViewing(null)}>
                <X aria-hidden="true" />
              </button>
            </header>
            <div className="pk-modal-body">
              {viewing.imageUrl && (
                <img className="of-view-image" src={viewing.imageUrl} alt="" />
              )}
              <p className="pk-view-meta">
                {viewing.code} · {viewing.offerType} · {viewing.serviceCategory} ·{" "}
                <span className={`of-status ${viewing.displayStatus.toLowerCase()}`}>
                  {viewing.displayStatus}
                </span>
              </p>
              {viewing.description && <p className="pk-view-desc">{viewing.description}</p>}
              <div className="pk-view-details">
                <span>Offer: <b>{viewing.offerValue}</b></span>
                <span>
                  Valid: <b>{dateLabel(viewing.startDate)} – {dateLabel(viewing.endDate)}</b>
                </span>
                <span>
                  Applies to:{" "}
                  <b>
                    {viewing.applyToAllServices
                      ? `All ${viewing.serviceCategory} services`
                      : "Selected services"}
                  </b>
                </span>
                <span>
                  Redemption limit:{" "}
                  <b>{viewing.redemptionLimit === null ? "No limit" : viewing.redemptionLimit}</b>
                </span>
                <span>Per customer: <b>{viewing.perCustomerLimit}</b></span>
                <span>Eligibility: <b>{AUDIENCE_LABELS[viewing.audience]}</b></span>
                <span>Redemptions: <b>{viewing.redemptions.toLocaleString("en-IN")}</b></span>
                <span>Revenue: <b>{money(viewing.revenue)}</b></span>
                <span>
                  Displays: <b>{visibility}{viewing.scheduleForLater ? " · scheduled for later" : ""}</b>
                </span>
              </div>
              <div className="pk-view-actions">
                <button type="button" onClick={() => openEdit(viewing)}>
                  <Pencil aria-hidden="true" /> Edit
                </button>
                <button type="button" onClick={() => openDuplicate(viewing)}>
                  <Copy aria-hidden="true" /> Duplicate
                </button>
                <button type="button" className="danger" onClick={() => void handleDelete(viewing)}>
                  <Trash2 aria-hidden="true" /> Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="pk-toast" role="status">{toast}</div>}
    </div>
  );
}

export default OffersView;