"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";
/* eslint-disable @next/next/no-img-element -- service photos come from R2 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Grid2X2,
  List,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { ServicesPageHeader } from "./services-subnav";
import AddServiceModal, {
  type NewServiceValues,
  type ServiceInitialValues,
} from "./add-service-modal";
import { apiFetch } from "@/lib/auth-client";
import { avatarColor } from "@/lib/avatarColor";
import {
  useServicesStore,
  type ApiService,
  type ServiceCategoryPrices,
} from "@/store/servicesStore";
import { confirm } from "@/store/confirmStore";
import "../../styles/all-services.css";

const ROWS_OPTIONS = [8, 12, 24];

/** The optional per-category price keys, in display order. */
const CATEGORY_LABELS: Array<{ key: keyof ServiceCategoryPrices; label: string }> = [
  { key: "women", label: "Women" },
  { key: "men", label: "Men" },
  { key: "child", label: "Child" },
];

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

/** Prices a customer can actually pay: set category prices plus the base
 *  price as the fallback for any category without one. Used for the
 *  "₹min – ₹max" label in the table. */
function effectivePrices(service: ApiService): number[] {
  const catValues = CATEGORY_LABELS
    .map(({ key }) => service.categoryPrices?.[key])
    .filter((value): value is number => typeof value === "number" && value >= 0);
  if (catValues.length === CATEGORY_LABELS.length) return catValues;
  return [service.price, ...catValues];
}

function priceRange(service: ApiService): string {
  const values = [...new Set(effectivePrices(service))].sort((a, b) => a - b);
  if (values.length <= 1) return money(values[0] ?? service.price);
  return `${money(values[0])} – ${money(values[values.length - 1])}`;
}

/** API row → add/edit-modal prefill values. */
function toInitialValues(service: ApiService): ServiceInitialValues {
  return {
    name: service.name,
    price: service.price,
    duration: service.durationMinutes,
    description: service.description ?? "",
    active: service.isActive,
    imageUrl: service.imageUrl,
    categoryPrices: service.categoryPrices ?? {},
  };
}

function AllServicesPage() {
  // Real catalog from the Zustand store (one source of truth for the app).
  const services = useServicesStore((state) => state.services);
  const status = useServicesStore((state) => state.status);
  const error = useServicesStore((state) => state.error);
  const fetchServices = useServicesStore((state) => state.fetchServices);
  const addService = useServicesStore((state) => state.addService);
  const updateService = useServicesStore((state) => state.updateService);
  const removeService = useServicesStore((state) => state.removeService);

  const [statusFilter, setStatusFilter] = useState("All Services");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [gridView, setGridView] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  // null → the modal creates a new service; set → it edits this one.
  const [editing, setEditing] = useState<ApiService | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 920);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Call the API on page load (and again whenever we navigate back here).
  useEffect(() => {
    void fetchServices();
  }, [fetchServices]);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  // Track the mobile breakpoint so we can switch to a modal preview.
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 920);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Body scroll lock + Escape close for the mobile detail modal.
  useEffect(() => {
    if (!showDetailModal) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); setShowDetailModal(false); return; }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [showDetailModal]);

  // Effective selection: the clicked row, falling back to the first service
  // once data arrives (this also covers "the selected service was deleted").
  const selected = services.find((service) => service.id === selectedId) ?? services[0] ?? null;

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((service) =>
      (statusFilter === "All Services" || (statusFilter === "Active") === service.isActive) &&
      (!q || `${service.name} ${service.description ?? ""}`.toLowerCase().includes(q))
    );
  }, [services, statusFilter, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  /** Creates (POST) or updates (PATCH) via the shared modal payload. */
  async function saveService(values: NewServiceValues) {
    const form = new FormData();
    form.set("name", values.name);
    form.set("price", String(values.price));
    form.set("durationMinutes", String(values.duration));
    form.set("description", values.description);
    form.set("active", String(values.active));
    // Only the categories the user filled in; "{}" clears them all.
    form.set("categoryPrices", JSON.stringify(values.categoryPrices ?? {}));
    if (values.imageFile) form.set("image", values.imageFile);

    if (editing) {
      if (values.removeImage) form.set("removeImage", "true");
      const data = await apiFetch<{ service: ApiService }>(
        `/api/v1/services/${editing.id}`,
        { method: "PATCH", body: form },
      );
      updateService(data.service);
      showToast(`${values.name} updated.`);
    } else {
      const data = await apiFetch<{ service: ApiService }>("/api/v1/services", {
        method: "POST",
        body: form,
      });
      addService(data.service);
      setSelectedId(data.service.id);
      showToast(`${values.name} added.`);
    }
    setModalOpen(false);
    setEditing(null);
  }

  /** Deletes via the global custom confirm popup (never window.confirm). */
  async function remove(service: ApiService) {
    const confirmed = await confirm({
      title: "Delete service?",
      message: `${service.name} will be permanently removed from your service list. This action cannot be undone.`,
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/v1/services/${service.id}`, { method: "DELETE" });
      removeService(service.id);
      // If the deleted row was selected, the derived fallback in `selected`
      // automatically moves the preview to the next service.
      showToast(`${service.name} deleted.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete the service.");
    }
  }

  const firstLoad = status === "loading" && services.length === 0;
  const loadFailed = status === "error" && services.length === 0;

  return (
    <div className="services-page">
      <ServicesPageHeader
        title="All Services"
        subtitle="View, add and manage all salon services with their pricing, duration and photos."
        actionLabel="Add Service"
        onAction={() => { setEditing(null); setModalOpen(true); }}
      />

      <div className="sp-workspace">
        {/* Catalog ----------------------------------------------------- */}
        <section className="sp-catalog">
          <div className="sp-toolbar">
            <button
              type="button"
              className="sp-filter-btn"
              title="Clear filters"
              aria-label="Clear filters"
              onClick={() => { setStatusFilter("All Services"); setQuery(""); setPage(1); }}
            >
              <Filter aria-hidden="true" />
            </button>
            <select className="sp-select" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} aria-label="Status">
              <option>All Services</option><option>Active</option><option>Inactive</option>
            </select>
            <label className="sp-search">
              <Search aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search services..." aria-label="Search services" />
            </label>
            <div className="sp-view-toggle">
              <button type="button" className={!gridView ? "active" : ""} onClick={() => setGridView(false)} aria-label="List view"><List aria-hidden="true" /></button>
              <button type="button" className={gridView ? "active" : ""} onClick={() => setGridView(true)} aria-label="Grid view"><Grid2X2 aria-hidden="true" /></button>
            </div>
          </div>

          <div className="sp-table-wrap">
            {firstLoad || loadFailed ? (
              <div className="sp-empty">
                {firstLoad ? (
                  <SkeletonLoader variant="table" label="Loading services" rows={5} />
                ) : (
                  <>
                    <p>{error ?? "Could not load services."}</p>
                    <button type="button" onClick={() => void fetchServices()}>
                      <RefreshCw aria-hidden="true" /> Retry
                    </button>
                  </>
                )}
              </div>
            ) : !gridView ? (
              <table className="sp-table">
                <thead>
                  <tr>
                    <th>Service Name</th>
                    <th>Duration</th>
                    <th>Price</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.map((service) => (
                    <tr key={service.id} className={selected?.id === service.id ? "selected" : ""} onClick={() => { setSelectedId(service.id); if (isMobile) setShowDetailModal(true); }}>
                      <td>
                        <div className="sp-person">
                          {service.imageUrl
                            ? <img src={service.imageUrl} alt="" />
                            : <span className="sp-fallback" aria-hidden="true" style={{ backgroundColor: avatarColor(service.id) }} />}
                          <strong className="sp-service-name">{service.name}</strong>
                        </div>
                      </td>
                      <td>{service.durationMinutes} min</td>
                      <td className="sp-price">{priceRange(service)}</td>
                      <td><span className={`sp-status ${service.isActive ? "" : "inactive"}`}>{service.isActive ? "Active" : "Inactive"}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="sp-grid-view">
                {paged.map((service) => (
                  <button key={service.id} type="button" className={selected?.id === service.id ? "selected" : ""} onClick={() => setSelectedId(service.id)}>
                    {service.imageUrl
                      ? <img src={service.imageUrl} alt="" />
                      : <span className="sp-fallback" aria-hidden="true" style={{ backgroundColor: avatarColor(service.id) }} />}
                    <strong className="sp-service-name">{service.name}</strong>
                    <span>{priceRange(service)} · {service.durationMinutes} min</span>
                  </button>
                ))}
              </div>
            )}
            {!firstLoad && !loadFailed && paged.length === 0 && (
              <div className="sp-empty">
                <p>{services.length === 0 ? "No services added yet." : "No services match your filters."}</p>
              </div>
            )}
          </div>

          <footer className="sp-footer">
            <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} services</span>
            <div className="sp-pager">
              <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
                <button key={number} type="button" className={number === currentPage ? "active" : ""} onClick={() => setPage(number)}>{number}</button>
              ))}
              <button type="button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
            </div>
            <label className="sp-rows">Rows per page:
              <select value={rowsPerPage} onChange={(event) => { setRowsPerPage(Number(event.target.value)); setPage(1); }}>
                {ROWS_OPTIONS.map((option) => <option key={option}>{option}</option>)}
              </select>
            </label>
          </footer>
        </section>

        {/* Preview ----------------------------------------------------- */}
        {!isMobile && (
          <section className="sp-detail">
            {!selected ? (
              <div className="sp-empty">Select a service to see its pricing preview.</div>
            ) : (
              <>
                <div className="sp-detail-head">
                  {selected.imageUrl
                    ? <img src={selected.imageUrl} alt="" />
                    : <span className="sp-fallback" aria-hidden="true" style={{ backgroundColor: avatarColor(selected.id) }} />}
                  <div className="sp-detail-title">
                    <div className="sp-title-row">
                      <h2>{selected.name}</h2>
                      <span className={`sp-status ${selected.isActive ? "" : "inactive"}`}>{selected.isActive ? "Active" : "Inactive"}</span>
                    </div>
                    <p>Service ID: {selected.id}</p>
                  </div>
                  <div className="sp-detail-actions">
                    <button type="button" className="sp-edit" onClick={() => { setEditing(selected); setModalOpen(true); }}>
                      <Pencil aria-hidden="true" /> Edit
                    </button>
                    <button type="button" className="sp-icon danger" title="Delete service" aria-label="Delete service" onClick={() => remove(selected)}>
                      <Trash2 aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="sp-detail-body">
                  <div className="sp-box">
                    <h3>Pricing</h3>
                    <div className="sp-price-list">
                      <div className="sp-price-row">
                        <span className="sp-price-label">Base Price</span>
                        <span className="sp-price-value">{money(selected.price)}</span>
                      </div>
                      {CATEGORY_LABELS.map(({ key, label }) => {
                        const value = selected.categoryPrices?.[key];
                        return (
                          <div className="sp-price-row" key={key}>
                            <span className="sp-price-label">{label}</span>
                            {typeof value === "number"
                              ? <span className="sp-price-value">{money(value)}</span>
                              : <span className="sp-price-value muted">Uses base price</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="sp-box">
                    <h3>Details</h3>
                    <div className="sp-price-list">
                      <div className="sp-price-row">
                        <span className="sp-price-label">Duration</span>
                        <span className="sp-price-value">{selected.durationMinutes} min</span>
                      </div>
                      <div className="sp-price-row">
                        <span className="sp-price-label">Status</span>
                        <span className={`sp-status ${selected.isActive ? "" : "inactive"}`}>{selected.isActive ? "Active" : "Inactive"}</span>
                      </div>
                    </div>
                    {selected.description && <p className="sp-desc">{selected.description}</p>}
                  </div>
                </div>
              </>
            )}
          </section>
        )}
      </div>

      {modalOpen && (
        <AddServiceModal
          initial={editing ? toInitialValues(editing) : undefined}
          onClose={() => { setModalOpen(false); setEditing(null); }}
          onSave={saveService}
        />
      )}
      {isMobile && selectedId && showDetailModal && selected && (
        <div
          className="sp-modal-backdrop"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setShowDetailModal(false); }}
        >
          <div className="sp-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="sp-modal-title">
            <div className="sp-modal-head">
              <h2 id="sp-modal-title">{selected.name}</h2>
              <button type="button" aria-label="Close preview" onClick={() => setShowDetailModal(false)}>
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <div className="sp-modal-body">
              <div className="sp-detail-head" style={{ gap: "0.75em" }}>
                {selected.imageUrl
                  ? <img src={selected.imageUrl} alt="" style={{ width: "4em", height: "4em", borderRadius: "0.625em", objectFit: "cover" }} />
                  : <span className="sp-fallback" aria-hidden="true" style={{ backgroundColor: avatarColor(selected.id), width: "4em", height: "4em", borderRadius: "0.625em" }} />}
                <div className="sp-detail-title" style={{ minWidth: 0, flex: 1 }}>
                  <div className="sp-title-row">
                    <h2 style={{ margin: 0, fontSize: "1.125em", fontWeight: 800 }}>{selected.name}</h2>
                    <span className={`sp-status ${selected.isActive ? "" : "inactive"}`}>{selected.isActive ? "Active" : "Inactive"}</span>
                  </div>
                  <p style={{ margin: "0.3125em 0 0", color: "var(--muted)", fontSize: "0.8125em" }}>Service ID: {selected.id}</p>
                </div>
              </div>

              <div className="sp-detail-body" style={{ padding: "0.25em 0 0" }}>
                <div className="sp-box">
                  <h3>Pricing</h3>
                  <div className="sp-price-list">
                    <div className="sp-price-row">
                      <span className="sp-price-label">Base Price</span>
                      <span className="sp-price-value">{money(selected.price)}</span>
                    </div>
                    {CATEGORY_LABELS.map(({ key, label }) => {
                      const value = selected.categoryPrices?.[key];
                      return (
                        <div className="sp-price-row" key={key}>
                          <span className="sp-price-label">{label}</span>
                          {typeof value === "number"
                            ? <span className="sp-price-value">{money(value)}</span>
                            : <span className="sp-price-value muted">Uses base price</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="sp-box">
                  <h3>Details</h3>
                  <div className="sp-price-list">
                    <div className="sp-price-row">
                      <span className="sp-price-label">Duration</span>
                      <span className="sp-price-value">{selected.durationMinutes} min</span>
                    </div>
                    <div className="sp-price-row">
                      <span className="sp-price-label">Status</span>
                      <span className={`sp-status ${selected.isActive ? "" : "inactive"}`}>{selected.isActive ? "Active" : "Inactive"}</span>
                    </div>
                  </div>
                  {selected.description && <p className="sp-desc">{selected.description}</p>}
                </div>
              </div>
            </div>
            <div className="sp-modal-foot">
              <button type="button" onClick={() => setShowDetailModal(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="sp-toast" role="status">{toast}</div>}
    </div>
  );
}

export default AllServicesPage;