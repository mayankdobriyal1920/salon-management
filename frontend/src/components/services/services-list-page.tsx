"use client";
/* eslint-disable @next/next/no-img-element -- service photos come from R2 / fallback icon */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Scissors,
  Search,
  Trash2,
} from "lucide-react";
import { ServicesPageHeader } from "./services-subnav";
import AddServiceModal, { type NewServiceValues } from "./add-service-modal";
import { apiFetch } from "@/lib/auth-client";
import "../../styles/services-list.css";

const ROWS_OPTIONS = [8, 12, 24];

/** One service row as returned by GET /api/v1/services. */
export interface ApiService {
  id: string;
  name: string;
  price: number;
  durationMinutes: number;
  description: string | null;
  isActive: boolean;
  imageUrl: string | null;
}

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

function ServicesListPage() {
  const [services, setServices] = useState<ApiService[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("All Status");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [modalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await apiFetch<{ services: ApiService[] }>("/api/v1/services");
        if (active) setServices(data.services);
      } catch (err) {
        if (active) showToast(err instanceof Error ? err.message : "Could not load services.");
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((service) =>
      (status === "All Status" || (status === "Active") === service.isActive) &&
      (!q || `${service.name} ${service.description ?? ""}`.toLowerCase().includes(q))
    );
  }, [services, status, query]);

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
    setServices((prev) => [...prev, data.service]);
    setModalOpen(false);
    showToast(`${values.name} added.`);
  }

  async function remove(service: ApiService) {
    if (!window.confirm(`Delete service ${service.name}?`)) return;
    try {
      await apiFetch(`/api/v1/services/${service.id}`, { method: "DELETE" });
      setServices((prev) => prev.filter((item) => item.id !== service.id));
      showToast(`${service.name} deleted.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete the service.");
    }
  }

  return (
    <div className="services-page">
      <ServicesPageHeader
        title="Services & Pricing"
        subtitle="Create and manage salon services with their price, duration and photo."
        actionLabel="Add Service"
        onAction={() => setModalOpen(true)}
      />

      <section className="sl-card">
        <div className="sl-head">
          <div>
            <h2>Service List ({filtered.length})</h2>
            <p>View, manage and update all salon services.</p>
          </div>
          <div className="sl-toolbar">
            <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} aria-label="Filter by status">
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
                        : <span className="sl-avatar-fallback"><Scissors aria-hidden="true" /></span>}
                      <span>
                        <strong>{service.name}</strong>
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
            <div className="sl-empty">{loading ? "Loading services…" : "No services found."}</div>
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
          onClose={() => setModalOpen(false)}
          onSave={addNewService}
        />
      )}
      {toast && <div className="sl-toast" role="status">{toast}</div>}
    </div>
  );
}

export default ServicesListPage;