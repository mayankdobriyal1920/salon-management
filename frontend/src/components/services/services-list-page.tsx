"use client";
/* eslint-disable @next/next/no-img-element -- service photos come from R2 / fallback icon */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
  Plus,
  RefreshCw,
  Scissors,
  Search,
  Trash2,
} from "lucide-react";
import { ServicesPageHeader } from "./services-subnav";
import AddServiceModal, {
  type NewServiceValues,
  type ServiceInitialValues,
} from "./add-service-modal";
import { apiFetch } from "@/lib/auth-client";
import { useServicesStore, type ApiService } from "@/store/servicesStore";
import { confirm } from "@/store/confirmStore";
import "../../styles/services-list.css";

const ROWS_OPTIONS = [8, 12, 24];

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

/** 90 → "1h 30m", 45 → "45m". */
function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

/** Fallback avatar palette — services without a photo get a solid colour
 *  circle. The colour is hashed from the service id, so it is stable across
 *  renders/pages (no jumping around on re-fetch) but looks random. */
const AVATAR_COLORS = [
  "#7C3AED", // violet
  "#2563EB", // blue
  "#0D9488", // teal
  "#16A34A", // green
  "#D97706", // amber
  "#E11D48", // rose
  "#DB2777", // pink
  "#4F46E5", // indigo
];

function avatarColor(seed: string): string {
  let hash = 5381;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) + hash + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

/** API row → edit-modal prefill values. */
function toInitialValues(service: ApiService): ServiceInitialValues {
  return {
    name: service.name,
    price: service.price,
    duration: service.durationMinutes,
    description: service.description ?? "",
    active: service.isActive,
    imageUrl: service.imageUrl,
  };
}

function ServicesListPage() {
  // The catalog lives in the Zustand store; the page loads it on mount.
  const services = useServicesStore((state) => state.services);
  const status = useServicesStore((state) => state.status);
  const error = useServicesStore((state) => state.error);
  const fetchServices = useServicesStore((state) => state.fetchServices);
  const addService = useServicesStore((state) => state.addService);
  const updateService = useServicesStore((state) => state.updateService);
  const removeService = useServicesStore((state) => state.removeService);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [modalOpen, setModalOpen] = useState(false);
  // null → the modal creates a new service; set → it edits this one.
  const [editing, setEditing] = useState<ApiService | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Call the API on page load (and again whenever we navigate back here).
  useEffect(() => {
    void fetchServices();
  }, [fetchServices]);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((service: ApiService) =>
      (statusFilter === "All Status" || (statusFilter === "Active") === service.isActive) &&
      (!q || `${service.name} ${service.description ?? ""}`.toLowerCase().includes(q))
    );
  }, [services, statusFilter, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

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
    closeServiceModal();
    showToast(`${values.name} added.`);
  }

  /** Updates the edited service via PATCH /api/v1/services/:id (multipart). */
  async function updateExistingService(service: ApiService, values: NewServiceValues) {
    const form = new FormData();
    form.set("name", values.name);
    form.set("price", String(values.price));
    form.set("durationMinutes", String(values.duration));
    form.set("description", values.description);
    form.set("active", String(values.active));
    if (values.imageFile) form.set("image", values.imageFile);
    if (values.removeImage) form.set("removeImage", "true");

    const data = await apiFetch<{ service: ApiService }>(
      `/api/v1/services/${service.id}`,
      { method: "PATCH", body: form },
    );
    updateService(data.service);
    closeServiceModal();
    showToast(`${values.name} updated.`);
  }

  /** The modal both creates and edits; route to the right handler. */
  async function saveService(values: NewServiceValues) {
    if (editing) await updateExistingService(editing, values);
    else await addNewService(values);
  }

  function closeServiceModal() {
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
        title="Services & Pricing"
        subtitle="Create and manage salon services with their price, duration and photo."
        actionLabel="Add Service"
        onAction={() => { setEditing(null); setModalOpen(true); }}
      />

      <section className="sl-card">
        <div className="sl-head">
          <div>
            <h2>Service List ({filtered.length})</h2>
            <p>View, manage and update all salon services.</p>
          </div>
          <div className="sl-toolbar">
            <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} aria-label="Filter by status">
              <option>All Status</option>
              <option>Active</option>
              <option>Inactive</option>
            </select>
            <label className="sl-search">
              <Search aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search services..." aria-label="Search services" />
            </label>
          </div>
        </div>

        <div className="sl-table-wrap">
          {firstLoad || loadFailed ? (
            <div className="sl-empty">
              {firstLoad ? (
                <p>Loading services…</p>
              ) : (
                <>
                  <p>{error ?? "Could not load services."}</p>
                  <button type="button" className="sl-retry" onClick={() => void fetchServices()}>
                    <RefreshCw aria-hidden="true" /> Retry
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              <table className="sl-table">
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Price</th>
                    <th>Duration</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.map((service) => (
                    <tr key={service.id}>
                      <td>
                        <span className="sl-person">
                          {service.imageUrl
                            ? <img src={service.imageUrl} alt="" />
                            : <span className="sl-avatar-fallback" aria-hidden="true" style={{ backgroundColor: avatarColor(service.id) }} />}
                          <span>
                            <strong className="sl-service-name">{service.name}</strong>
                            {service.description && <small>{service.description}</small>}
                          </span>
                        </span>
                      </td>
                      <td className="sl-price">{money(service.price)}</td>
                      <td className="sl-duration"><Clock aria-hidden="true" /> {formatDuration(service.durationMinutes)}</td>
                      <td>
                        <span className={`sl-status ${service.isActive ? "s0" : "s3"}`}>
                          <i />{service.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td>
                        <div className="sl-actions">
                          <button type="button" aria-label={`Edit ${service.name}`} onClick={() => { setEditing(service); setModalOpen(true); }}>
                            <Pencil aria-hidden="true" />
                          </button>
                          <button type="button" className="danger" aria-label={`Delete ${service.name}`} onClick={() => remove(service)}>
                            <Trash2 aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {paged.length === 0 && (
                <div className="sl-empty">
                  {services.length === 0 ? (
                    <>
                      <span className="sl-empty-icon" aria-hidden="true"><Scissors /></span>
                      <p className="sl-empty-title">No services added yet</p>
                      <p>Create your first service to start taking appointments.</p>
                      <button type="button" className="sl-empty-action" onClick={() => setModalOpen(true)}>
                        <Plus aria-hidden="true" /> Add Service
                      </button>
                    </>
                  ) : (
                    <p>No services match your filters.</p>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <footer className="sl-footer">
          <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} services</span>
          <div className="sl-pager">
            <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
              <button key={number} type="button" className={number === currentPage ? "active" : ""} onClick={() => setPage(number)}>{number}</button>
            ))}
            <button type="button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
          </div>
          <label className="sl-rows">Rows per page:
            <select value={rowsPerPage} onChange={(event) => { setRowsPerPage(Number(event.target.value)); setPage(1); }}>
              {ROWS_OPTIONS.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
        </footer>
      </section>

      {modalOpen && (
        <AddServiceModal
          initial={editing ? toInitialValues(editing) : undefined}
          onClose={closeServiceModal}
          onSave={saveService}
        />
      )}
      {toast && <div className="sl-toast" role="status">{toast}</div>}
    </div>
  );
}

export default ServicesListPage;