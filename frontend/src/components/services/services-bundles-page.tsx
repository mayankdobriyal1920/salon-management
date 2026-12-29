"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";
/* eslint-disable @next/next/no-img-element -- bundle photos come from R2 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Grid2X2,
  List,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { ServicesPageHeader } from "./services-subnav";
import AddBundleModal, {
  type NewBundleValues,
  type BundleInitialValues,
} from "./add-bundle-modal";
import { apiFetch } from "@/lib/auth-client";
import { avatarColor } from "@/lib/avatarColor";
import {
  bundleDuration,
  bundleTotal,
  useBundlesStore,
  type ApiBundle,
} from "@/store/bundlesStore";
import { useServicesStore, type ApiService } from "@/store/servicesStore";
import { confirm } from "@/store/confirmStore";
import "../../styles/services-bundles.css";

const ROWS_OPTIONS = [8, 12, 24];

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

/** Bundle → add/edit-modal prefill values. */
function toInitialValues(bundle: ApiBundle): BundleInitialValues {
  return {
    name: bundle.name,
    price: bundle.price,
    description: bundle.description ?? "",
    active: bundle.isActive,
    imageUrl: bundle.imageUrl,
    serviceIds: bundle.services.map((service) => service.id),
  };
}

/** API row → modal service-picker option. */
function toServiceOption(service: ApiService) {
  return {
    id: service.id,
    name: service.name,
    price: service.price,
    durationMinutes: service.durationMinutes,
  };
}

function ServicesBundlesPage() {
  // Real catalogs from the Zustand stores (one source of truth for the app).
  const bundles = useBundlesStore((state) => state.bundles);
  const status = useBundlesStore((state) => state.status);
  const error = useBundlesStore((state) => state.error);
  const fetchBundles = useBundlesStore((state) => state.fetchBundles);
  const addBundle = useBundlesStore((state) => state.addBundle);
  const updateBundle = useBundlesStore((state) => state.updateBundle);
  const removeBundle = useBundlesStore((state) => state.removeBundle);

  // Services feed the modal's picker (and the "no services yet" hint).
  const services = useServicesStore((state) => state.services);
  const fetchServices = useServicesStore((state) => state.fetchServices);

  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [gridView, setGridView] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  // null → the modal creates a new bundle; set → it edits this one.
  const [editing, setEditing] = useState<ApiBundle | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Call the APIs on page load (and again whenever we navigate back here).
  useEffect(() => {
    void fetchBundles();
    void fetchServices();
  }, [fetchBundles, fetchServices]);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  // Effective selection: the clicked row, falling back to the first bundle
  // once data arrives (this also covers "the selected bundle was deleted").
  const selected = bundles.find((bundle) => bundle.id === selectedId) ?? bundles[0] ?? null;

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bundles.filter((bundle) =>
      !q ||
      `${bundle.name} ${bundle.description ?? ""} ${bundle.services
        .map((service) => service.name)
        .join(" ")}`.toLowerCase().includes(q)
    );
  }, [bundles, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  /** Creates (POST) or updates (PATCH) via the shared modal payload. */
  async function saveBundle(values: NewBundleValues) {
    const form = new FormData();
    form.set("name", values.name);
    form.set("price", String(values.price));
    form.set("description", values.description);
    form.set("active", String(values.active));
    form.set("serviceIds", JSON.stringify(values.serviceIds));
    if (values.imageFile) form.set("image", values.imageFile);

    if (editing) {
      if (values.removeImage) form.set("removeImage", "true");
      const data = await apiFetch<{ bundle: ApiBundle }>(
        `/api/v1/bundles/${editing.id}`,
        { method: "PATCH", body: form },
      );
      updateBundle(data.bundle);
      showToast(`${values.name} updated.`);
    } else {
      const data = await apiFetch<{ bundle: ApiBundle }>("/api/v1/bundles", {
        method: "POST",
        body: form,
      });
      addBundle(data.bundle);
      setSelectedId(data.bundle.id);
      showToast(`${values.name} created.`);
    }
    setModalOpen(false);
    setEditing(null);
  }

  /** Deletes via the global custom confirm popup (never window.confirm). */
  async function remove(bundle: ApiBundle) {
    const confirmed = await confirm({
      title: "Delete bundle?",
      message: `${bundle.name} will be permanently removed from your bundle list. This action cannot be undone.`,
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/v1/bundles/${bundle.id}`, { method: "DELETE" });
      removeBundle(bundle.id);
      // If the deleted row was selected, the derived fallback in `selected`
      // automatically moves the preview to the next bundle.
      showToast(`${bundle.name} deleted.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete the bundle.");
    }
  }

  const firstLoad = status === "loading" && bundles.length === 0;
  const loadFailed = status === "error" && bundles.length === 0;

  return (
    <div className="services-page">
      <ServicesPageHeader
        title="Service Bundles"
        subtitle="Group services into combo packages and sell them at a special price."
        actionLabel="Add Bundle"
        onAction={() => { setEditing(null); setModalOpen(true); }}
      />

      <div className="sb-workspace">
        {/* List --------------------------------------------------------- */}
        <section className="sb-list">
          <div className="sb-list-head">
            <div>
              <h2>All Bundles ({filtered.length})</h2>
              <p>Create and manage combo packages with their own bundle pricing.</p>
            </div>
          </div>

          <div className="sb-toolbar">
            <label className="sb-search">
              <Search aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search bundles or services..." aria-label="Search bundles" />
            </label>
            <div className="sb-view-toggle">
              <button type="button" className={!gridView ? "active" : ""} onClick={() => setGridView(false)} aria-label="List view"><List aria-hidden="true" /></button>
              <button type="button" className={gridView ? "active" : ""} onClick={() => setGridView(true)} aria-label="Grid view"><Grid2X2 aria-hidden="true" /></button>
            </div>
          </div>

          <div className="sb-table-wrap">
            {firstLoad || loadFailed ? (
              <div className="sb-empty">
                {firstLoad ? (
                  <SkeletonLoader variant="table" label="Loading bundles" rows={5} />
                ) : (
                  <>
                    <p>{error ?? "Could not load bundles."}</p>
                    <button type="button" onClick={() => void fetchBundles()}>
                      <RefreshCw aria-hidden="true" /> Retry
                    </button>
                  </>
                )}
              </div>
            ) : !gridView ? (
              <table className="sb-table">
                <thead>
                  <tr>
                    <th>Bundle Name</th>
                    <th>Services</th>
                    <th>Bundle Price (₹)</th>
                    <th>Savings</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.map((bundle) => {
                    const savings = bundleTotal(bundle) - bundle.price;
                    return (
                      <tr key={bundle.id} className={selected?.id === bundle.id ? "selected" : ""} onClick={() => setSelectedId(bundle.id)}>
                        <td>
                          <div className="sb-person">
                            {bundle.imageUrl
                              ? <img src={bundle.imageUrl} alt="" />
                              : <span className="sb-fallback" aria-hidden="true" style={{ backgroundColor: avatarColor(bundle.id) }} />}
                            <strong>{bundle.name}</strong>
                          </div>
                        </td>
                        <td>{bundle.services.length} service{bundle.services.length === 1 ? "" : "s"}</td>
                        <td className="sb-price">{money(bundle.price)}</td>
                        <td>{savings > 0 ? <span className="sb-saving">{money(savings)}</span> : <span className="sb-none">—</span>}</td>
                        <td><span className={`sb-status ${bundle.isActive ? "" : "inactive"}`}>{bundle.isActive ? "Active" : "Inactive"}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="sb-grid-view">
                {paged.map((bundle) => (
                  <button key={bundle.id} type="button" className={selected?.id === bundle.id ? "selected" : ""} onClick={() => setSelectedId(bundle.id)}>
                    {bundle.imageUrl
                      ? <img src={bundle.imageUrl} alt="" />
                      : <span className="sb-fallback" aria-hidden="true" style={{ backgroundColor: avatarColor(bundle.id) }} />}
                    <strong>{bundle.name}</strong>
                    <span>{bundle.services.length} services · {money(bundle.price)}</span>
                  </button>
                ))}
              </div>
            )}
            {!firstLoad && !loadFailed && paged.length === 0 && (
              <div className="sb-empty">
                <p>{bundles.length === 0 ? "No bundles created yet." : "No bundles match your search."}</p>
              </div>
            )}
          </div>

          <footer className="sb-footer">
            <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} bundles</span>
            <div className="sb-pager">
              <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
                <button key={number} type="button" className={number === currentPage ? "active" : ""} onClick={() => setPage(number)}>{number}</button>
              ))}
              <button type="button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
            </div>
            <label className="sb-rows">Rows per page:
              <select value={rowsPerPage} onChange={(event) => { setRowsPerPage(Number(event.target.value)); setPage(1); }}>
                {ROWS_OPTIONS.map((option) => <option key={option}>{option}</option>)}
              </select>
            </label>
          </footer>
        </section>

        {/* Preview ------------------------------------------------------ */}
        <section className="sb-detail">
          {!selected ? (
            <div className="sb-empty">Select a bundle to see its details.</div>
          ) : (
            <>
              <div className="sb-detail-head">
                {selected.imageUrl
                  ? <img className="sb-detail-photo" src={selected.imageUrl} alt="" />
                  : <span className="sb-fallback large" aria-hidden="true" style={{ backgroundColor: avatarColor(selected.id) }} />}
                <div className="sb-detail-title">
                  <div className="sb-title-row">
                    <h2>{selected.name}</h2>
                    <span className={`sb-status ${selected.isActive ? "" : "inactive"}`}>{selected.isActive ? "Active" : "Inactive"}</span>
                  </div>
                  <p>Bundle ID: {selected.id} <span aria-hidden="true">•</span> {selected.services.length} service{selected.services.length === 1 ? "" : "s"}</p>
                </div>
                <div className="sb-detail-actions">
                  <button type="button" className="sb-edit" onClick={() => { setEditing(selected); setModalOpen(true); }}>
                    <Pencil aria-hidden="true" /> Edit
                  </button>
                  <button type="button" className="sb-icon danger" title="Delete bundle" aria-label="Delete bundle" onClick={() => remove(selected)}>
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="sb-detail-body">
                <div className="sb-card">
                  <h3>Pricing</h3>
                  <div className="sb-price-list">
                    <div className="sb-price-row">
                      <span className="sb-price-label">Bundle Price</span>
                      <span className="sb-price-value">{money(selected.price)}</span>
                    </div>
                    <div className="sb-price-row">
                      <span className="sb-price-label">Individual Total</span>
                      <span className="sb-price-value">{money(bundleTotal(selected))}</span>
                    </div>
                    <div className="sb-price-row">
                      <span className="sb-price-label">Savings</span>
                      {bundleTotal(selected) - selected.price > 0
                        ? <span className="sb-price-value saving">{money(bundleTotal(selected) - selected.price)}</span>
                        : <span className="sb-price-value muted">—</span>}
                    </div>
                  </div>
                </div>

                <div className="sb-card">
                  <h3>Included Services</h3>
                  <div className="sb-price-list">
                    {selected.services.map((service) => (
                      <div className="sb-price-row" key={service.id}>
                        <span className="sb-price-label">{service.name}</span>
                        <span className="sb-service-meta">{service.durationMinutes} min · {money(service.price)}</span>
                      </div>
                    ))}
                    <div className="sb-price-row">
                      <span className="sb-price-label">Total Duration</span>
                      <span className="sb-price-value">{bundleDuration(selected)} min</span>
                    </div>
                  </div>
                  {selected.description && <p className="sb-desc">{selected.description}</p>}
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {modalOpen && (
        <AddBundleModal
          services={services.map(toServiceOption)}
          initial={editing ? toInitialValues(editing) : undefined}
          onClose={() => { setModalOpen(false); setEditing(null); }}
          onSave={saveBundle}
        />
      )}
      {toast && <div className="sb-toast" role="status">{toast}</div>}
    </div>
  );
}

export default ServicesBundlesPage;