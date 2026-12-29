"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";
/* eslint-disable @next/next/no-img-element -- package photos come from R2 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clock3,
  Crown,
  Download,
  Hand,
  HandCoins,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import CreatePackageWizard, {
  type PackageServiceOption,
  type PackageWizardRecord,
  type PackageWizardValues,
} from "./create-package-wizard";
import { apiFetch } from "@/lib/auth-client";
import { useServicesStore } from "@/store/servicesStore";
import { useConfirmStore } from "@/store/confirmStore";
import "../../styles/packages.css";

type PackageStatus = "active" | "draft" | "inactive";

interface PackageItem {
  serviceId: string;
  name: string;
  price: number;
  durationMinutes: number;
  sessions: number;
}

interface ApiPackage {
  id: string;
  name: string;
  packageCode: string;
  description: string | null;
  category: string;
  regularPrice: number;
  price: number;
  validityMonths: number;
  status: PackageStatus;
  imageUrl: string | null;
  createdAt: string;
  items: PackageItem[];
}

const CATEGORIES = ["Hair", "Skin", "Nails", "Grooming", "Bridal"];
const STATUS_LABELS: Record<PackageStatus, string> = {
  active: "Active",
  draft: "Draft",
  inactive: "Inactive",
};
const ROWS_OPTIONS = [6, 12, 24];

const CATEGORY_STYLE: Record<string, { icon: LucideIcon; background: string; color: string }> = {
  Hair: { icon: Scissors, background: "var(--primary-soft)", color: "var(--primary)" },
  Skin: { icon: Sparkles, background: "var(--primary-soft)", color: "var(--category-skin)" },
  Nails: { icon: Hand, background: "var(--info-soft)", color: "var(--category-nail)" },
  Grooming: { icon: UserRound, background: "var(--warning-soft)", color: "var(--warning-text)" },
  Bridal: { icon: Crown, background: "var(--success-soft)", color: "var(--success-text)" },
};

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function discountOf(price: number, regularPrice: number): number {
  if (!regularPrice || regularPrice <= price) return 0;
  return Math.round(((regularPrice - price) / regularPrice) * 100);
}

function totalDuration(pkg: ApiPackage): number {
  return pkg.items.reduce((sum, item) => sum + item.durationMinutes * item.sessions, 0);
}

function servicesSummary(pkg: ApiPackage): string {
  return pkg.items
    .map((item) => `${item.name}${item.sessions > 1 ? ` × ${item.sessions}` : ""}`)
    .join(", ");
}

function PackagesPage() {
  const [packages, setPackages] = useState<ApiPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const services = useServicesStore((store) => store.services);
  const fetchServices = useServicesStore((store) => store.fetchServices);
  const confirmDialog = useConfirmStore((store) => store.confirm);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [listView, setListView] = useState(false);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(6);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [editing, setEditing] = useState<ApiPackage | null>(null);
  const [viewing, setViewing] = useState<ApiPackage | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  // Packages + the service catalog (for the wizard picker) load once.
  // Named function + direct call: an inline `void (async () => {…})()` gets
  // dropped from the client bundle by the bundler, so the API never fires.
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await apiFetch<{ packages: ApiPackage[] }>("/api/v1/packages");
        if (active) setPackages(data.packages);
      } catch (err) {
        if (active) setLoadError(err instanceof Error ? err.message : "Could not load packages.");
      } finally {
        if (active) setLoading(false);
      }
      try {
        await fetchServices();
      } catch { /* no services offered yet */ }
    }
    load();
    return () => { active = false; };
  }, [fetchServices]);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  /** Retry handler for the load-error state (user-initiated, not an effect). */
  async function retryLoad() {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiFetch<{ packages: ApiPackage[] }>("/api/v1/packages");
      setPackages(data.packages);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load packages.");
    } finally {
      setLoading(false);
    }
  }

  // Close the details modal on Escape.
  useEffect(() => {
    if (!viewing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setViewing(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [viewing]);

  const serviceOptions: PackageServiceOption[] = useMemo(
    () =>
      services
        .filter((service) => service.isActive)
        .map((service) => ({
          id: service.id,
          name: service.name,
          price: service.price,
          durationMinutes: service.durationMinutes,
        })),
    [services],
  );

  const stats = useMemo(() => ({
    total: packages.length,
    active: packages.filter((pkg) => pkg.status === "active").length,
    dormant: packages.filter((pkg) => pkg.status !== "active").length,
    savings: packages.reduce(
      (sum, pkg) => sum + Math.max(0, pkg.regularPrice - pkg.price),
      0,
    ),
  }), [packages]);

  const STATS: Array<{ label: string; icon: LucideIcon; value: string }> = [
    { label: "Total Packages", icon: Layers, value: String(stats.total) },
    { label: "Active", icon: CircleCheck, value: String(stats.active) },
    { label: "Draft / Inactive", icon: CircleX, value: String(stats.dormant) },
    { label: "Customer Savings", icon: HandCoins, value: money(stats.savings) },
  ];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return packages.filter((pkg) =>
      (!category || pkg.category === category) &&
      (!statusFilter || pkg.status === statusFilter) &&
      (!q ||
        `${pkg.name} ${pkg.packageCode} ${pkg.description ?? ""} ${pkg.category} ${servicesSummary(pkg)}`
          .toLowerCase()
          .includes(q)),
    );
  }, [packages, query, category, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  /** Next free PKG-### code based on the highest numeric suffix in use. */
  const initialCode = useMemo(() => {
    const max = packages.reduce((highest, pkg) => {
      const digits = Number(pkg.packageCode.replace(/\D/g, ""));
      return Number.isFinite(digits) ? Math.max(highest, digits) : highest;
    }, 0);
    return `PKG-${String(max + 1).padStart(3, "0")}`;
  }, [packages]);

  function openCreate() {
    setEditing(null);
    setWizardOpen(true);
  }

  function openEdit(pkg: ApiPackage) {
    setEditing(pkg);
    setViewing(null);
    setWizardOpen(true);
  }

  /** Creates (POST) or updates (PATCH) via multipart, same shape as bundles. */
  async function savePackage(values: PackageWizardValues, status: "active" | "draft") {
    const form = new FormData();
    form.set("name", values.name);
    form.set("packageCode", values.packageCode);
    form.set("category", values.category);
    form.set("description", values.description);
    form.set("price", String(values.price));
    form.set("validityMonths", String(values.validityMonths));
    form.set("status", status);
    form.set("items", JSON.stringify(values.items));
    if (values.imageFile) form.set("image", values.imageFile);

    if (editing) {
      if (values.removeImage) form.set("removeImage", "true");
      const data = await apiFetch<{ package: ApiPackage }>(
        `/api/v1/packages/${editing.id}`,
        { method: "PATCH", body: form },
      );
      setPackages((prev) => prev.map((pkg) => (pkg.id === data.package.id ? data.package : pkg)));
      showToast(`${values.name} updated.`);
    } else {
      const data = await apiFetch<{ package: ApiPackage }>("/api/v1/packages", {
        method: "POST",
        body: form,
      });
      setPackages((prev) => [...prev, data.package]);
      showToast(`${values.name} created.`);
    }
    setWizardOpen(false);
    setEditing(null);
  }

  /** Active ⇄ inactive toggle (drafts activate). */
  async function toggleStatus(pkg: ApiPackage) {
    const next: PackageStatus = pkg.status === "active" ? "inactive" : "active";
    const form = new FormData();
    form.set("status", next);
    try {
      const data = await apiFetch<{ package: ApiPackage }>(`/api/v1/packages/${pkg.id}`, {
        method: "PATCH",
        body: form,
      });
      setPackages((prev) => prev.map((item) => (item.id === data.package.id ? data.package : item)));
      showToast(next === "active" ? `${pkg.name} activated.` : `${pkg.name} deactivated.`);
    } catch {
      showToast("Could not update the status.");
    }
  }

  /** Deletes via the global custom confirm popup (never window.confirm). */
  async function handleDelete(pkg: ApiPackage) {
    const confirmed = await confirmDialog({
      title: "Delete package?",
      message: `${pkg.name} will be permanently removed. This action cannot be undone.`,
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/v1/packages/${pkg.id}`, { method: "DELETE" });
      setPackages((prev) => prev.filter((item) => item.id !== pkg.id));
      setViewing(null);
      showToast(`${pkg.name} deleted.`);
    } catch {
      showToast("Could not delete the package.");
    }
  }

  function exportCsv() {
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [
      ["Name", "Code", "Category", "Services", "Regular Price", "Package Price", "Discount %", "Validity (months)", "Status"],
      ...filtered.map((pkg) => [
        pkg.name, pkg.packageCode, pkg.category, servicesSummary(pkg),
        pkg.regularPrice, pkg.price, discountOf(pkg.price, pkg.regularPrice),
        pkg.validityMonths, STATUS_LABELS[pkg.status],
      ]),
    ].map((row) => row.map(quote).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `salondesk-packages-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Packages exported to CSV.");
  }

  function wizardRecord(): PackageWizardRecord | null {
    if (!editing) return null;
    return {
      name: editing.name,
      packageCode: editing.packageCode,
      description: editing.description ?? "",
      category: editing.category,
      price: editing.price,
      validityMonths: editing.validityMonths,
      imageUrl: editing.imageUrl,
      items: editing.items.map((item) => ({ serviceId: item.serviceId, sessions: item.sessions })),
    };
  }

  return (
    <div className="packages-page">
      {/* Intro ------------------------------------------------------------ */}
      <section className="pk-intro">
        <div>
          <h1>Packages</h1>
          <p>Bundle existing salon services into packages with special pricing and validity.</p>
        </div>
        <div className="pk-actions">
          <button type="button" onClick={exportCsv}>
            <Download aria-hidden="true" /> Export
          </button>
          <button type="button" className="pk-primary" onClick={openCreate}>
            <Plus aria-hidden="true" /> Create Package
          </button>
        </div>
      </section>

      {/* Stats -------------------------------------------------------------- */}
      <section className="pk-stats">
        {STATS.map(({ label, icon: Icon, value }) => (
          <div className="pk-stat" key={label}>
            <span className="pk-stat-icon"><Icon aria-hidden="true" /></span>
            <div>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          </div>
        ))}
      </section>

      <section className="pk-panel">
        {/* Filters ---------------------------------------------------------- */}
        <div className="pk-filters">
          <select aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select aria-label="Status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="">All Status</option>
            {(Object.keys(STATUS_LABELS) as PackageStatus[]).map((s) => (
              <option key={s} value={s}>{STATUS_LABELS[s]}</option>
            ))}
          </select>
          <label className="pk-search">
            <Search aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }}
              placeholder="Search by package name, service, or code..."
              aria-label="Search packages"
            />
          </label>
          <div className="pk-view-toggle">
            <button type="button" aria-label="Card view" className={listView ? "" : "active"} onClick={() => setListView(false)}>
              <Layers aria-hidden="true" />
            </button>
            <button type="button" aria-label="List view" className={listView ? "active" : ""} onClick={() => setListView(true)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M3 5h.01" /><path d="M3 12h.01" /><path d="M3 19h.01" />
                <path d="M8 5h13" /><path d="M8 12h13" /><path d="M8 19h13" />
              </svg>
            </button>
          </div>
        </div>

        {/* Cards / list ------------------------------------------------------ */}
        {loading ? (
          <SkeletonLoader variant="cards" label="Loading packages" cards={3} />
        ) : loadError ? (
          <p className="pk-nothing">
            {loadError}{" "}
            <button type="button" onClick={() => void retryLoad()}>
              Retry
            </button>
          </p>
        ) : !listView ? (
          <div className="pk-cards">
            {paged.map((pkg) => {
              const cat = CATEGORY_STYLE[pkg.category] ?? CATEGORY_STYLE.Hair;
              const off = discountOf(pkg.price, pkg.regularPrice);
              return (
                <article className="pk-card" key={pkg.id}>
                  <div className="pk-card-info">
                    <span className="pk-cat-tile" style={{ background: cat.background, color: cat.color }}>
                      {pkg.imageUrl
                        ? <img src={pkg.imageUrl} alt="" />
                        : <cat.icon aria-hidden="true" />}
                    </span>
                    <div className="pk-card-body">
                      <div className="pk-card-top">
                        <h2 title={pkg.name}>{pkg.name}</h2>
                        <span className={`pk-badge ${pkg.status}`}>{STATUS_LABELS[pkg.status]}</span>
                      </div>
                      <div className="pk-desc" title={pkg.description ?? ""}>{pkg.description || `Code ${pkg.packageCode}`}</div>
                      <div className="pk-price">
                        <strong>{money(pkg.price)}</strong>
                        {off > 0 && <s>{money(pkg.regularPrice)}</s>}
                        {off > 0 && <span className="pk-off">{off}% OFF</span>}
                      </div>
                      <div className="pk-details">
                        <span><CalendarDays aria-hidden="true" /> Validity: {pkg.validityMonths} Month{pkg.validityMonths === 1 ? "" : "s"}</span>
                        <span><Layers aria-hidden="true" /> Services: {pkg.items.length}</span>
                        <span><Clock3 aria-hidden="true" /> {totalDuration(pkg)} min total</span>
                      </div>
                    </div>
                  </div>
                  <div className="pk-tools">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={pkg.status === "active"}
                      className={`pk-switch ${pkg.status === "active" ? "on" : ""}`}
                      onClick={() => void toggleStatus(pkg)}
                    >
                      <i aria-hidden="true" /> {pkg.status === "active" ? "Active" : "Inactive"}
                    </button>
                    <button type="button" aria-label={`Edit ${pkg.name}`} onClick={() => openEdit(pkg)}><Pencil aria-hidden="true" /></button>
                    <button type="button" aria-label={`More about ${pkg.name}`} onClick={() => setViewing(pkg)}><MoreHorizontal aria-hidden="true" /></button>
                  </div>
                </article>
              );
            })}
            {paged.length === 0 && (
              <p className="pk-nothing">
                {packages.length === 0
                  ? "No packages yet."
                  : "No matches found."}{" "}
                {packages.length === 0 ? (
                  <button type="button" onClick={openCreate}>Create your first package</button>
                ) : (
                  <button type="button" onClick={() => { setCategory(""); setStatusFilter(""); setQuery(""); }}>
                    Clear filters
                  </button>
                )}
              </p>
            )}
          </div>
        ) : (
          <div className="pk-table-wrap">
            <table className="pk-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Services</th>
                  <th>Price</th>
                  <th>Validity</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((pkg) => (
                  <tr key={pkg.id}>
                    <td className="pk-code">{pkg.packageCode}</td>
                    <td>
                      <b>{pkg.name}</b>
                      <small>{pkg.description || servicesSummary(pkg)}</small>
                    </td>
                    <td>{pkg.category}</td>
                    <td>{pkg.items.length}<small>{servicesSummary(pkg)}</small></td>
                    <td className="pk-amount">
                      {money(pkg.price)}
                      {discountOf(pkg.price, pkg.regularPrice) > 0 && <s>{money(pkg.regularPrice)}</s>}
                    </td>
                    <td>{pkg.validityMonths} mo</td>
                    <td><span className={`pk-badge ${pkg.status}`}>{STATUS_LABELS[pkg.status]}</span></td>
                    <td className="pk-tools">
                      <button type="button" aria-label={`Edit ${pkg.name}`} onClick={() => openEdit(pkg)}><Pencil aria-hidden="true" /></button>
                      <button type="button" aria-label={`More about ${pkg.name}`} onClick={() => setViewing(pkg)}><MoreHorizontal aria-hidden="true" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {paged.length === 0 && <div className="pk-nothing">No matches found.</div>}
          </div>
        )}

        {/* Pagination -------------------------------------------------------- */}
        <footer className="pk-footer">
          <span>
            Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} –{" "}
            {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length}{" "}
            packages
          </span>
          <div className="pk-pages">
            <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>
              <ChevronLeft aria-hidden="true" />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button key={p} type="button" className={p === currentPage ? "active" : ""} onClick={() => setPage(p)}>{p}</button>
            ))}
            <button type="button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
          <label className="pk-size">
            Rows per page:{" "}
            <select aria-label="Rows per page" value={rowsPerPage} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }}>
              {ROWS_OPTIONS.map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
        </footer>
      </section>

      {/* Create / edit wizard -------------------------------------------------- */}
      {wizardOpen && (
        <CreatePackageWizard
          services={serviceOptions}
          record={wizardRecord()}
          initialCode={editing?.packageCode ?? initialCode}
          onClose={() => { setWizardOpen(false); setEditing(null); }}
          onSave={savePackage}
        />
      )}

      {/* Details (more) modal -------------------------------------------------- */}
      {viewing && (
        <div className="pk-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setViewing(null); }}>
          <div className="pk-modal" role="dialog" aria-modal="true" aria-labelledby="pk-view-title">
            <header className="pk-modal-head">
              <h2 id="pk-view-title">{viewing.name}</h2>
              <button type="button" aria-label="Close" onClick={() => setViewing(null)}><X aria-hidden="true" /></button>
            </header>
            <div className="pk-modal-body">
              <p className="pk-view-meta">
                {viewing.packageCode} · {viewing.category} ·{" "}
                <span className={`pk-badge ${viewing.status}`}>{STATUS_LABELS[viewing.status]}</span>
              </p>
              {viewing.description && <p className="pk-view-desc">{viewing.description}</p>}
              <div className="pk-view-details">
                <span>Package price: <b>{money(viewing.price)}</b></span>
                <span>Regular price: <b>{money(viewing.regularPrice)}</b></span>
                {discountOf(viewing.price, viewing.regularPrice) > 0 && (
                  <span>Savings: <b>{money(viewing.regularPrice - viewing.price)} ({discountOf(viewing.price, viewing.regularPrice)}% off)</b></span>
                )}
                <span>Validity: <b>{viewing.validityMonths} month{viewing.validityMonths === 1 ? "" : "s"}</b></span>
                <span>Total duration: <b>{totalDuration(viewing)} min</b></span>
                {viewing.items.map((item) => (
                  <span key={item.serviceId}>
                    {item.name}{item.sessions > 1 ? ` × ${item.sessions}` : ""}: <b>{money(item.price * item.sessions)}</b>
                  </span>
                ))}
              </div>
              <div className="pk-view-actions">
                <button type="button" onClick={() => openEdit(viewing)}><Pencil aria-hidden="true" /> Edit</button>
                <button type="button" className="danger" onClick={() => void handleDelete(viewing)}><Trash2 aria-hidden="true" /> Delete</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="pk-toast" role="status">{toast}</div>}
    </div>
  );
}

export default PackagesPage;