"use client";
/* eslint-disable @next/next/no-img-element -- add-on photos come from R2 */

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
  Sparkles,
  Trash2,
} from "lucide-react";
import { ServicesPageHeader } from "./services-subnav";
import AddAddonModal, {
  type NewAddonValues,
  type AddonInitialValues,
} from "./add-addon-modal";
import { apiFetch } from "@/lib/auth-client";
import { avatarColor } from "@/lib/avatarColor";
import {
  ADDON_CATEGORIES,
  useAddonsStore,
  type ApiAddon,
} from "@/store/addonsStore";
import { confirm } from "@/store/confirmStore";
import "../../styles/services-addons.css";

const ROWS_OPTIONS = [8, 12, 24];

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

/** API row → add/edit-modal prefill values. */
function toInitialValues(addon: ApiAddon): AddonInitialValues {
  return {
    name: addon.name,
    category: addon.category,
    price: addon.price,
    duration: addon.durationMinutes,
    description: addon.description ?? "",
    active: addon.isActive,
    imageUrl: addon.imageUrl,
  };
}

function ServicesAddonsPage() {
  // Real catalog from the Zustand store (one source of truth for the app).
  const addons = useAddonsStore((state) => state.addons);
  const status = useAddonsStore((state) => state.status);
  const error = useAddonsStore((state) => state.error);
  const fetchAddons = useAddonsStore((state) => state.fetchAddons);
  const addAddon = useAddonsStore((state) => state.addAddon);
  const updateAddon = useAddonsStore((state) => state.updateAddon);
  const removeAddon = useAddonsStore((state) => state.removeAddon);

  // "" = every category; otherwise one of ADDON_CATEGORIES.
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [gridView, setGridView] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  // null → the modal creates a new add-on; set → it edits this one.
  const [editing, setEditing] = useState<ApiAddon | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Call the API on page load (and again whenever we navigate back here).
  useEffect(() => {
    void fetchAddons();
  }, [fetchAddons]);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  // Effective selection: the clicked row, falling back to the first add-on
  // once data arrives (this also covers "the selected add-on was deleted").
  const selected = addons.find((addon) => addon.id === selectedId) ?? addons[0] ?? null;

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return addons.filter((addon) =>
      (category === "" || addon.category === category) &&
      (!q || `${addon.name} ${addon.description ?? ""}`.toLowerCase().includes(q))
    );
  }, [addons, category, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  /** Creates (POST) or updates (PATCH) via the shared modal payload. */
  async function saveAddon(values: NewAddonValues) {
    const form = new FormData();
    form.set("name", values.name);
    form.set("category", values.category);
    form.set("price", String(values.price));
    form.set("durationMinutes", String(values.duration));
    form.set("description", values.description);
    form.set("active", String(values.active));
    if (values.imageFile) form.set("image", values.imageFile);

    if (editing) {
      if (values.removeImage) form.set("removeImage", "true");
      const data = await apiFetch<{ addon: ApiAddon }>(
        `/api/v1/addons/${editing.id}`,
        { method: "PATCH", body: form },
      );
      updateAddon(data.addon);
      showToast(`${values.name} updated.`);
    } else {
      const data = await apiFetch<{ addon: ApiAddon }>("/api/v1/addons", {
        method: "POST",
        body: form,
      });
      addAddon(data.addon);
      setSelectedId(data.addon.id);
      showToast(`${values.name} added.`);
    }
    setModalOpen(false);
    setEditing(null);
  }

  /** Deletes via the global custom confirm popup (never window.confirm). */
  async function remove(addon: ApiAddon) {
    const confirmed = await confirm({
      title: "Delete add-on?",
      message: `${addon.name} will be permanently removed from your add-on list. This action cannot be undone.`,
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/v1/addons/${addon.id}`, { method: "DELETE" });
      removeAddon(addon.id);
      // If the deleted row was selected, the derived fallback in `selected`
      // automatically moves the preview to the next add-on.
      showToast(`${addon.name} deleted.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete the add-on.");
    }
  }

  const firstLoad = status === "loading" && addons.length === 0;
  const loadFailed = status === "error" && addons.length === 0;
  const listTitle = category ? `${category} Add-ons` : "All Add-ons";

  return (
    <div className="services-page">
      <ServicesPageHeader
        title="Add-ons"
        subtitle="Create and manage add-on services offered alongside your main services."
        actionLabel="Add Add-on"
        onAction={() => { setEditing(null); setModalOpen(true); }}
      />

      <div className="sa-workspace">
        {/* Category rail ------------------------------------------------ */}
        <nav className="sa-rail" aria-label="Add-on categories">
          <button
            type="button"
            className={category === "" ? "active" : ""}
            onClick={() => { setCategory(""); setPage(1); }}
          >
            <Grid2X2 aria-hidden="true" />
            All Add-ons ({addons.length})
          </button>
          {ADDON_CATEGORIES.map((name) => (
            <button
              key={name}
              type="button"
              className={category === name ? "active" : ""}
              onClick={() => { setCategory(name); setPage(1); }}
            >
              <Sparkles aria-hidden="true" />
              {name} Add-ons ({addons.filter((addon) => addon.category === name).length})
            </button>
          ))}
        </nav>

        {/* List --------------------------------------------------------- */}
        <section className="sa-list">
          <div className="sa-list-head">
            <div>
              <h2>{listTitle} ({filtered.length})</h2>
              <p>Create and manage add-on services that can be offered with main services.</p>
            </div>
          </div>

          <div className="sa-toolbar">
            <label className="sa-filter">
              <Filter aria-hidden="true" />
              <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} aria-label="Category">
                <option value="">All Categories</option>
                {ADDON_CATEGORIES.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            <label className="sa-search">
              <Search aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search add-ons..." aria-label="Search add-ons" />
            </label>
            <div className="sa-view-toggle">
              <button type="button" className={!gridView ? "active" : ""} onClick={() => setGridView(false)} aria-label="List view"><List aria-hidden="true" /></button>
              <button type="button" className={gridView ? "active" : ""} onClick={() => setGridView(true)} aria-label="Grid view"><Grid2X2 aria-hidden="true" /></button>
            </div>
          </div>

          <div className="sa-table-wrap">
            {firstLoad || loadFailed ? (
              <div className="sa-empty">
                {firstLoad ? (
                  <p>Loading add-ons…</p>
                ) : (
                  <>
                    <p>{error ?? "Could not load add-ons."}</p>
                    <button type="button" onClick={() => void fetchAddons()}>
                      <RefreshCw aria-hidden="true" /> Retry
                    </button>
                  </>
                )}
              </div>
            ) : !gridView ? (
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Add-on Name</th>
                    <th>Category</th>
                    <th>Price (₹)</th>
                    <th>Duration</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.map((addon) => (
                    <tr key={addon.id} className={selected?.id === addon.id ? "selected" : ""} onClick={() => setSelectedId(addon.id)}>
                      <td>
                        <div className="sa-person">
                          {addon.imageUrl
                            ? <img src={addon.imageUrl} alt="" />
                            : <span className="sa-icon-fallback" aria-hidden="true" style={{ backgroundColor: avatarColor(addon.id) }} />}
                          <strong>{addon.name}</strong>
                        </div>
                      </td>
                      <td><span className="sa-category">{addon.category}</span></td>
                      <td className="sa-price">{money(addon.price)}</td>
                      <td>{addon.durationMinutes} min</td>
                      <td><span className={`sa-status ${addon.isActive ? "" : "inactive"}`}>{addon.isActive ? "Active" : "Inactive"}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="sa-grid-view">
                {paged.map((addon) => (
                  <button key={addon.id} type="button" className={selected?.id === addon.id ? "selected" : ""} onClick={() => setSelectedId(addon.id)}>
                    {addon.imageUrl
                      ? <img src={addon.imageUrl} alt="" />
                      : <span className="sa-icon-fallback" aria-hidden="true" style={{ backgroundColor: avatarColor(addon.id) }} />}
                    <strong>{addon.name}</strong>
                    <small>{addon.category}</small>
                    <span>{money(addon.price)} · {addon.durationMinutes} min</span>
                  </button>
                ))}
              </div>
            )}
            {!firstLoad && !loadFailed && paged.length === 0 && (
              <div className="sa-empty">
                <p>{addons.length === 0 ? "No add-ons added yet." : "No add-ons match your filters."}</p>
              </div>
            )}
          </div>

          <footer className="sa-footer">
            <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} add-ons</span>
            <div className="sa-pager">
              <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
                <button key={number} type="button" className={number === currentPage ? "active" : ""} onClick={() => setPage(number)}>{number}</button>
              ))}
              <button type="button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
            </div>
            <label className="sa-rows">Rows per page:
              <select value={rowsPerPage} onChange={(event) => { setRowsPerPage(Number(event.target.value)); setPage(1); }}>
                {ROWS_OPTIONS.map((option) => <option key={option}>{option}</option>)}
              </select>
            </label>
          </footer>
        </section>

        {/* Preview ------------------------------------------------------ */}
        <section className="sa-detail">
          {!selected ? (
            <div className="sa-empty">Select an add-on to see its details.</div>
          ) : (
            <>
              <div className="sa-detail-head">
                {selected.imageUrl
                  ? <img className="sa-detail-photo" src={selected.imageUrl} alt="" />
                  : <span className="sa-icon-fallback large" aria-hidden="true" style={{ backgroundColor: avatarColor(selected.id) }} />}
                <div className="sa-detail-title">
                  <div className="sa-title-row">
                    <h2>{selected.name}</h2>
                    <span className={`sa-status ${selected.isActive ? "" : "inactive"}`}>{selected.isActive ? "Active" : "Inactive"}</span>
                  </div>
                  <p>{selected.category} <span aria-hidden="true">•</span> Add-on ID: {selected.id}</p>
                </div>
                <div className="sa-detail-actions">
                  <button type="button" className="sa-edit" onClick={() => { setEditing(selected); setModalOpen(true); }}>
                    <Pencil aria-hidden="true" /> Edit
                  </button>
                  <button type="button" className="sa-icon danger" title="Delete add-on" aria-label="Delete add-on" onClick={() => remove(selected)}>
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="sa-detail-body">
                <div className="sa-card">
                  <h3>Pricing</h3>
                  <div className="sa-price-list">
                    <div className="sa-price-row">
                      <span className="sa-price-label">Price</span>
                      <span className="sa-price-value">{money(selected.price)}</span>
                    </div>
                    <div className="sa-price-row">
                      <span className="sa-price-label">Duration</span>
                      <span className="sa-price-value">{selected.durationMinutes} min</span>
                    </div>
                  </div>
                </div>

                <div className="sa-card">
                  <h3>Details</h3>
                  <div className="sa-price-list">
                    <div className="sa-price-row">
                      <span className="sa-price-label">Status</span>
                      <span className={`sa-status ${selected.isActive ? "" : "inactive"}`}>{selected.isActive ? "Active" : "Inactive"}</span>
                    </div>
                  </div>
                  {selected.description && <p className="sa-desc">{selected.description}</p>}
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {modalOpen && (
        <AddAddonModal
          initial={editing ? toInitialValues(editing) : undefined}
          onClose={() => { setModalOpen(false); setEditing(null); }}
          onSave={saveAddon}
        />
      )}
      {toast && <div className="sa-toast" role="status">{toast}</div>}
    </div>
  );
}

export default ServicesAddonsPage;