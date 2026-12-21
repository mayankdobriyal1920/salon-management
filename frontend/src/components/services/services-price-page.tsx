"use client";
/* eslint-disable @next/next/no-img-element -- service photos come from R2 */

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Grid2X2,
  List,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { ServicesPageHeader } from "./services-subnav";
import AddServiceModal, { type NewServiceValues } from "./add-service-modal";
import { apiFetch } from "@/lib/auth-client";
import { avatarColor } from "@/lib/avatarColor";
import { useServicesStore, type ApiService } from "@/store/servicesStore";
import { confirm } from "@/store/confirmStore";
import "../../styles/services-price.css";

const ROWS_OPTIONS = [8, 12, 24];

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

/** Editable subset of the selected service (kept as strings for inputs). */
type Draft = { price: string; duration: string; active: boolean };

function ServicesPricePage() {
  // Real catalog from the Zustand store (same source as the Service List).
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
  const [draft, setDraft] = useState<Draft>({ price: "", duration: "", active: true });
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Call the API on page load (and again whenever we navigate back here).
  useEffect(() => {
    void fetchServices();
  }, [fetchServices]);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  // Effective selection: the clicked row, falling back to the first service
  // once data arrives (this also covers "the selected service was deleted").
  const selected = services.find((service) => service.id === selectedId) ?? services[0] ?? null;

  // Keep the draft in sync with the selection using React's render-time
  // adjustment pattern — no effect, so no flash of stale values.
  const [draftForId, setDraftForId] = useState<string | null>(null);
  if (selected && draftForId !== selected.id) {
    setDraftForId(selected.id);
    setDraft({
      price: String(selected.price),
      duration: String(selected.durationMinutes),
      active: selected.isActive,
    });
  }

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

  const dirty = selected
    ? Number(draft.price) !== selected.price ||
      Math.round(Number(draft.duration)) !== selected.durationMinutes ||
      draft.active !== selected.isActive
    : false;

  function resetDraft() {
    if (!selected) return;
    setDraft({
      price: String(selected.price),
      duration: String(selected.durationMinutes),
      active: selected.isActive,
    });
  }

  /** Persists price/duration/status via PATCH (photo is left untouched). */
  async function saveChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || saving) return;
    const price = Number(draft.price);
    const duration = Math.round(Number(draft.duration));
    if (draft.price.trim() === "" || !(price >= 0)) {
      showToast("Enter a valid price.");
      return;
    }
    if (!(duration >= 1)) {
      showToast("Enter a duration of at least one minute.");
      return;
    }
    setSaving(true);
    try {
      const form = new FormData();
      form.set("name", selected.name);
      form.set("price", String(price));
      form.set("durationMinutes", String(duration));
      form.set("description", selected.description ?? "");
      form.set("active", String(draft.active));
      const data = await apiFetch<{ service: ApiService }>(
        `/api/v1/services/${selected.id}`,
        { method: "PATCH", body: form },
      );
      updateService(data.service);
      showToast("Price changes saved.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save the changes.");
    } finally {
      setSaving(false);
    }
  }

  /** Creates the service via POST /api/v1/services (multipart: fields + photo). */
  async function addNewService(values: NewServiceValues) {
    const form = new FormData();
    form.set("name", values.name);
    form.set("price", String(values.price));
    form.set("durationMinutes", String(values.duration));
    form.set("description", values.description);
    form.set("active", String(values.active));
    if (values.imageFile) form.set("image", values.imageFile);

    const data = await apiFetch<{ service: ApiService }>("/api/v1/services", {
      method: "POST",
      body: form,
    });
    addService(data.service);
    setSelectedId(data.service.id);
    setModalOpen(false);
    showToast(`${values.name} added.`);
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
      // automatically moves the detail panel to the next service.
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
        title="Price Management"
        subtitle="Set and manage service prices and durations for your salon."
        actionLabel="Add Service"
        onAction={() => setModalOpen(true)}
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
                  <p>Loading services…</p>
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
                    <th>Base Price (₹)</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.map((service) => (
                    <tr key={service.id} className={selected?.id === service.id ? "selected" : ""} onClick={() => setSelectedId(service.id)}>
                      <td>
                        <div className="sp-person">
                          {service.imageUrl
                            ? <img src={service.imageUrl} alt="" />
                            : <span className="sp-fallback" aria-hidden="true" style={{ backgroundColor: avatarColor(service.id) }} />}
                          <strong className="sp-service-name">{service.name}</strong>
                        </div>
                      </td>
                      <td>{service.durationMinutes} min</td>
                      <td className="sp-price">{money(service.price)}</td>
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
                    <span>{money(service.price)} · {service.durationMinutes} min</span>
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

        {/* Detail ------------------------------------------------------ */}
        <section className="sp-detail">
          {!selected ? (
            <div className="sp-empty">Select a service to edit its pricing.</div>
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
                  <button type="button" className="sp-icon danger" title="Delete service" aria-label="Delete service" onClick={() => remove(selected)}>
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              </div>

              <form className="sp-detail-body" onSubmit={saveChanges}>
                <div className="sp-box">
                  <h3>Base Pricing</h3>
                  <div className="sp-base">
                    <label className="sp-field"><span>Base Price (₹) <em>*</em></span><input type="number" min="0" step="0.01" value={draft.price} onChange={(event) => setDraft({ ...draft, price: event.target.value })} /></label>
                    <label className="sp-field"><span>Duration (minutes) <em>*</em></span><input type="number" min="1" max="1440" step="1" value={draft.duration} onChange={(event) => setDraft({ ...draft, duration: event.target.value })} /></label>
                  </div>
                </div>

                <div className="sp-box">
                  <h3>Availability</h3>
                  <div className="sp-status-row">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={draft.active}
                      aria-label="Service status"
                      className={`sp-switch ${draft.active ? "on" : ""}`}
                      onClick={() => setDraft({ ...draft, active: !draft.active })}
                    ><span /></button>
                    <strong>{draft.active ? "Active (Visible to customers)" : "Inactive (Hidden from customers)"}</strong>
                  </div>
                </div>

                <footer className="sp-detail-footer">
                  <button type="button" className="sp-cancel" onClick={resetDraft} disabled={!dirty || saving}>Cancel</button>
                  <button type="submit" className="sp-save" disabled={!dirty || saving}>{saving ? "Saving…" : "Save Changes"}</button>
                </footer>
              </form>
            </>
          )}
        </section>
      </div>

      {modalOpen && (
        <AddServiceModal
          onClose={() => setModalOpen(false)}
          onSave={addNewService}
        />
      )}
      {toast && <div className="sp-toast" role="status">{toast}</div>}
    </div>
  );
}

export default ServicesPricePage;