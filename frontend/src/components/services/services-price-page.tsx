"use client";
/* eslint-disable @next/next/no-img-element -- service thumbnails are static assets */

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Filter,
  Grid2X2,
  Info,
  List,
  MoreVertical,
  Plus,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { ServicesPageHeader } from "./services-subnav";
import AddServiceModal, { type NewServiceValues } from "./add-service-modal";
import "../../styles/services-price.css";

/* ------------------------------------------------------------------ */
/* Demo catalog local to this page. The real service catalog lives     */
/* behind GET /api/v1/services (see services-list-page).               */
/* ------------------------------------------------------------------ */

interface Variation {
  name: string;
  duration: number;
  price: number;
  popular: boolean;
  active: boolean;
}

interface Service {
  id: number;
  name: string;
  category: number;
  duration: number;
  price: number;
  active: boolean;
  type: "Single Service" | "Add-on" | "Package";
  description: string;
  photo: string;
  media: string[];
  variants: Variation[];
  /** online booking, customer app, staff assignment, membership */
  settings: [boolean, boolean, boolean, boolean];
  code?: string;
  staff?: string;
  resource?: string;
  buffer?: number;
  notice?: number;
  seo?: string;
  keywords?: string;
  /** price display: online booking, customer app, includes tax, custom price at POS */
  priceSettings?: [boolean, boolean, boolean, boolean];
  taxRate?: number;
}

const STORAGE_KEY = "salondesk-services-v1";
const CATEGORIES = [
  "All Services", "Hair Services", "Skin & Beauty", "Spa & Wellness",
  "Nail Services", "Men's Grooming", "Packages", "Add-ons",
];

const photo = (index: number) => `/services/photo-${index}.png`;

function variant(name: string, duration: number, price: number, popular = false): Variation {
  return { name, duration, price, popular, active: true };
}

function makeService(
  id: number, name: string, category: number, duration: number, price: number, photoIndex: number,
  variants: Variation[] = [], media: number[] = [], description = ""
): Service {
  return {
    id, name, category, duration, price, active: true,
    type: category === 7 ? "Add-on" : category === 6 ? "Package" : "Single Service",
    description, photo: photo(photoIndex),
    media: media.map(photo),
    variants,
    settings: [true, true, false, false],
  };
}

function buildInitialServices(): Service[] {
  const list: Service[] = [
    makeService(1, "Haircut", 1, 30, 499, 3, [
      variant("Men's Haircut", 30, 499, true),
      variant("Women's Haircut", 45, 699),
      variant("Kid's Haircut (Below 12)", 20, 399),
    ], [3, 11, 12], "Professional haircut with consultation\nand styling."),
    makeService(2, "Hair Colour", 1, 90, 2499, 4),
    makeService(3, "Beard Trim", 5, 20, 299, 5),
    makeService(4, "Facial", 2, 60, 1899, 6),
    makeService(5, "Hair Spa", 1, 60, 1499, 7),
    makeService(6, "Manicure", 4, 45, 699, 8),
    makeService(7, "Pedicure", 4, 60, 899, 9),
    makeService(8, "De-Tan Facial", 2, 45, 1299, 10),
  ];
  const extras: Array<[string, number, number, number]> = [
    ["Blow Dry", 1, 45, 699], ["Root Touch Up", 1, 45, 1299], ["Highlights", 1, 120, 3499],
    ["Balayage", 1, 150, 4999], ["Keratin Treatment", 1, 120, 4999], ["Hair Smoothening", 1, 120, 3999],
    ["Hair Wash", 1, 30, 399], ["Hair Styling", 1, 45, 799], ["Deep Conditioning", 1, 45, 999],
    ["Clean Up", 2, 30, 699], ["Eyebrow Threading", 2, 15, 199], ["Face Wax", 2, 30, 499],
    ["Hydrating Facial", 2, 60, 1799], ["Brightening Facial", 2, 60, 1999],
    ["Party Makeup", 2, 60, 2499], ["Bridal Makeup", 2, 120, 6999],
    ["Head Massage", 3, 30, 899], ["Foot Reflexology", 3, 45, 1199], ["Body Scrub", 3, 45, 1299],
    ["Back Massage", 3, 30, 999], ["Aromatherapy", 3, 45, 1999], ["Scalp Massage", 3, 30, 899],
    ["Gel Polish", 4, 45, 899], ["Nail Art", 4, 30, 499], ["Nail Extensions", 4, 60, 1499],
    ["Beard Styling", 5, 20, 299], ["Beard Colour", 5, 30, 499], ["Grooming Ritual", 5, 45, 899],
    ["Men's Facial", 5, 45, 1299], ["Hot Towel Shave", 5, 45, 799], ["Classic Shave Deluxe", 5, 40, 699],
    ["Bridal Package", 6, 180, 9999], ["Hair & Spa Combo", 6, 120, 3999],
    ["Wedding Grooming", 6, 150, 7999], ["Nail Care Bundle", 6, 90, 2499],
    ["Extra Wash", 7, 10, 199], ["Hair Serum", 7, 10, 299], ["Scalp Mask", 7, 15, 399],
    ["Nail Polish Removal", 7, 15, 199], ["Extra Massage", 7, 15, 499],
  ];
  extras.forEach(([name, category, duration, price], index) => {
    list.push(makeService(list.length + 1, name, category, duration, price, 3 + (index % 8)));
  });
  return list;
}

const INITIAL_SERVICES = buildInitialServices();

const TABS = ["Pricing & Variations", "Taxes & Charges", "Branch Pricing", "More Settings"] as const;
type PriceTab = (typeof TABS)[number];

const PRICE_SETTINGS = [
  "Show price in online booking",
  "Show price in customer app",
  "Price includes tax",
  "Allow custom price at billing (POS)",
];

const BRANCHES = ["Main Branch, Pune", "Koregaon Park", "Baner", "Aundh"];
const ROWS_OPTIONS = [8, 12, 24];

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function defaultPriceSettings(): [boolean, boolean, boolean, boolean] {
  return [true, true, false, false];
}

function ServicesPricePage() {
  const [services, setServices] = useState<Service[]>(INITIAL_SERVICES);
  const [selectedId, setSelectedId] = useState(1);
  const [draft, setDraft] = useState<Service>(() => clone(INITIAL_SERVICES[0]));
  const [categoryFilter, setCategoryFilter] = useState(0);
  const [statusFilter, setStatusFilter] = useState("All Services");
  const [query, setQuery] = useState("");
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [gridView, setGridView] = useState(false);
  const [tab, setTab] = useState<PriceTab>("Pricing & Variations");
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [updateBy, setUpdateBy] = useState("Percentage");
  const [change, setChange] = useState("10");
  const [direction, setDirection] = useState<"increase" | "decrease">("increase");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        const parsed = stored ? (JSON.parse(stored) as Service[]) : null;
        if (active && Array.isArray(parsed) && parsed.length) {
          setServices(parsed);
          setSelectedId(parsed[0].id);
          setDraft(clone(parsed[0]));
        }
      } catch { /* fall back to sample data */ }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  useEffect(() => {
    if (menuFor === null) return;
    const close = () => setMenuFor(null);
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, [menuFor]);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  function persist(next: Service[]) {
    setServices(next);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }

  const matching = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((service) =>
      (categoryFilter === 0 || service.category === categoryFilter) &&
      (statusFilter === "All Services" || (statusFilter === "Active") === service.active) &&
      (!q || `${service.name} ${CATEGORIES[service.category]}`.toLowerCase().includes(q))
    );
  }, [services, categoryFilter, statusFilter, query]);

  const totalPages = Math.max(1, Math.ceil(matching.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = matching.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const selected = services.find((service) => service.id === selectedId) ?? null;
  const dirty = selected ? JSON.stringify(selected) !== JSON.stringify(draft) : false;

  function select(service: Service) {
    setSelectedId(service.id);
    setDraft(clone(service));
    setTab("Pricing & Variations");
    setMenuFor(null);
  }

  function resetDraft() {
    if (selected) setDraft(clone(selected));
  }

  function saveChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.name.trim() || !(draft.duration > 0) || !(draft.price >= 0)) {
      showToast("Check the base price and duration.");
      return;
    }
    const next = services.map((service) => (service.id === draft.id ? { ...clone(draft) } : service));
    persist(next);
    showToast("Price changes saved.");
  }

  function saveNewService(values: NewServiceValues) {
    const id = Math.max(0, ...services.map((s) => s.id)) + 1;
    const entry: Service = {
      id,
      name: values.name,
      category: 1,
      duration: values.duration,
      price: values.price,
      active: values.active,
      type: "Single Service",
      description: values.description,
      photo: photo(3),
      media: [],
      variants: [],
      settings: [true, true, false, false],
      priceSettings: defaultPriceSettings(),
      taxRate: 18,
    };
    persist([...services, entry]);
    setSelectedId(id);
    setDraft(clone(entry));
    setModalOpen(false);
    showToast("New service created.");
  }

  function duplicate(service: Service) {
    const id = Math.max(0, ...services.map((s) => s.id)) + 1;
    const copy = { ...clone(service), id, name: `${service.name} (Copy)` };
    persist([...services, copy]);
    select(copy);
    showToast("Service duplicated.");
  }

  function remove(service: Service) {
    if (!window.confirm(`Delete service ${service.name}?`)) return;
    const next = services.filter((s) => s.id !== service.id);
    persist(next);
    if (selectedId === service.id && next.length) select(next[0]);
    showToast("Service deleted.");
  }

  function updateVariant(index: number, patch: Partial<Service["variants"][number]>) {
    setDraft((current) => ({
      ...current,
      variants: current.variants.map((value, i) => (i === index ? { ...value, ...patch } : value)),
    }));
  }

  function applyBulkUpdate() {
    const amount = Number(change);
    if (!(amount > 0)) { showToast("Enter a change value greater than zero."); return; }
    const factor = direction === "increase" ? 1 : -1;
    setDraft((current) => ({
      ...current,
      price: Math.max(0, updatePrice(current.price, amount, factor)),
      variants: current.variants.map((value) => ({
        ...value,
        price: Math.max(0, updatePrice(value.price, amount, factor)),
      })),
    }));
    showToast(`Prices updated by ${amount}${updateBy === "Percentage" ? "%" : " ₹"}.`);
  }

  function updatePrice(value: number, amount: number, factor: number): number {
    return updateBy === "Percentage"
      ? Math.round(value * (1 + (factor * amount) / 100))
      : Math.round(value + factor * amount);
  }

  function togglePriceSetting(index: number) {
    setDraft((current) => {
      const priceSettings = [...(current.priceSettings ?? defaultPriceSettings())] as [boolean, boolean, boolean, boolean];
      priceSettings[index] = !priceSettings[index];
      return { ...current, priceSettings };
    });
  }

  const allChecked = paged.length > 0 && paged.every((service) => checked.has(service.id));
  const priceSettings = draft.priceSettings ?? defaultPriceSettings();

  return (
    <div className="services-page">
      <ServicesPageHeader
        title="Price Management"
        subtitle="Set and manage service prices, variations, taxes and branch-wise pricing."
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
              onClick={() => { setCategoryFilter(0); setStatusFilter("All Services"); setQuery(""); setPage(1); }}
            >
              <Filter aria-hidden="true" />
            </button>
            <select className="sp-select" value={categoryFilter} onChange={(event) => { setCategoryFilter(Number(event.target.value)); setPage(1); }} aria-label="Category">
              <option value={0}>All Categories</option>
              {CATEGORIES.slice(1).map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
            </select>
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
            {!gridView ? (
              <table className="sp-table">
                <thead>
                  <tr>
                    <th className="sp-check">
                      <input type="checkbox" checked={allChecked} onChange={() => setChecked(allChecked ? new Set() : new Set(paged.map((s) => s.id)))} aria-label="Select page" />
                    </th>
                    <th>Service Name</th>
                    <th>Category</th>
                    <th>Duration</th>
                    <th>Base Price (₹)</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {paged.map((service) => (
                    <tr key={service.id} className={selectedId === service.id ? "selected" : ""} onClick={() => select(service)}>
                      <td className="sp-check" onClick={(event) => event.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked.has(service.id)}
                          onChange={() => setChecked((prev) => {
                            const next = new Set(prev);
                            if (next.has(service.id)) next.delete(service.id);
                            else next.add(service.id);
                            return next;
                          })}
                          aria-label={`Select ${service.name}`}
                        />
                      </td>
                      <td>
                        <div className="sp-person">
                          <img src={service.photo} alt="" />
                          <div><strong>{service.name}</strong><small>{service.code || `SERV-${String(service.id).padStart(3, "0")}`}</small></div>
                        </div>
                      </td>
                      <td><span className="sp-category">{CATEGORIES[service.category]}</span></td>
                      <td>{service.duration} min</td>
                      <td className="sp-price">{money(service.price)}</td>
                      <td><span className={`sp-status ${service.active ? "active" : "inactive"}`}>{service.active ? "Active" : "Inactive"}</span></td>
                      <td className="sp-row-actions" onClick={(event) => event.stopPropagation()}>
                        <button
                          aria-label={`More actions for ${service.name}`}
                          aria-expanded={menuFor === service.id}
                          onClick={() => setMenuFor(menuFor === service.id ? null : service.id)}
                        >
                          <MoreVertical aria-hidden="true" />
                        </button>
                        {menuFor === service.id && (
                          <div className="sp-row-menu" role="menu">
                            <button role="menuitem" onClick={() => { setMenuFor(null); select(service); }}><Eye aria-hidden="true" /> View pricing</button>
                            <button role="menuitem" onClick={() => { setMenuFor(null); duplicate(service); }}><Copy aria-hidden="true" /> Duplicate</button>
                            <button role="menuitem" onClick={() => { setMenuFor(null); remove(service); }}><Trash2 aria-hidden="true" /> Delete</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="sp-grid-view">
                {paged.map((service) => (
                  <button key={service.id} type="button" className={selectedId === service.id ? "selected" : ""} onClick={() => select(service)}>
                    <img src={service.photo} alt="" />
                    <strong>{service.name}</strong>
                    <small>{CATEGORIES[service.category]}</small>
                    <span>{money(service.price)} · {service.duration} min</span>
                  </button>
                ))}
              </div>
            )}
            {paged.length === 0 && <div className="sp-empty">No services found.</div>}
          </div>

          <footer className="sp-footer">
            <span>Showing {matching.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, matching.length)} of {matching.length} services</span>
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
          <div className="sp-detail-head">
            <img src={draft.photo} alt="" />
            <div className="sp-detail-title">
              <div className="sp-title-row">
                <h2>{draft.name || "Service"}</h2>
                <span className={`sp-status ${draft.active ? "active" : "inactive"}`}>{draft.active ? "Active" : "Inactive"}</span>
              </div>
              <p>{CATEGORIES[draft.category]} <span aria-hidden="true">•</span> Service ID: {draft.code || `SERV-${String(draft.id).padStart(3, "0")}`}</p>
            </div>
            <div className="sp-detail-actions">
              <button type="button" className="sp-preview" onClick={() => showToast("Preview is not available in this demo.")}><Eye aria-hidden="true" /> Preview</button>
              <button type="button" className="sp-icon" title="Duplicate service" aria-label="Duplicate service" onClick={() => duplicate(draft)}><Copy aria-hidden="true" /></button>
              <button type="button" className="sp-icon danger" title="Delete service" aria-label="Delete service" onClick={() => remove(draft)}><Trash2 aria-hidden="true" /></button>
            </div>
          </div>

          <nav className="sp-tabs" aria-label="Price details">
            {TABS.map((label) => (
              <button key={label} type="button" className={tab === label ? "active" : ""} aria-pressed={tab === label} onClick={() => setTab(label)}>{label}</button>
            ))}
          </nav>

          <form className="sp-detail-body" onSubmit={saveChanges}>
            {tab === "Pricing & Variations" && (
              <>
                <div className="sp-box">
                  <h3>Base Pricing</h3>
                  <div className="sp-base">
                    <label className="sp-field"><span>Base Price (₹) <em>*</em></span><input type="number" min="0" value={draft.price} onChange={(event) => setDraft({ ...draft, price: Number(event.target.value) })} /></label>
                    <div className="sp-field">
                      <span>Duration <em>*</em></span>
                      <div className="sp-duration-row">
                        <input type="number" min="1" value={draft.duration} onChange={(event) => setDraft({ ...draft, duration: Number(event.target.value) })} aria-label="Duration" />
                        <select defaultValue="Minutes" aria-label="Duration unit"><option>Minutes</option><option>Hours</option></select>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="sp-box">
                  <div className="sp-box-head">
                    <h3>Service Variations ({draft.variants.length})</h3>
                    <button type="button" className="sp-outline" onClick={() => setDraft({ ...draft, variants: [...draft.variants, { name: "", duration: 30, price: 0, popular: false, active: true }] })}>
                      <Plus aria-hidden="true" /> Add Variation
                    </button>
                  </div>
                  <div className="sp-table-wrap">
                    <table className="sp-variation-table">
                      <thead><tr><th>Variation Name</th><th>Duration</th><th>Price (₹)</th><th>Popular</th><th>Status</th></tr></thead>
                      <tbody>
                        {draft.variants.map((value, index) => (
                          <tr key={`${value.name}-${index}`}>
                            <td><input aria-label="Variation name" value={value.name} onChange={(event) => updateVariant(index, { name: event.target.value })} /></td>
                            <td><input aria-label="Variation duration" type="number" min="0" value={value.duration} onChange={(event) => updateVariant(index, { duration: Number(event.target.value) })} /></td>
                            <td><input aria-label="Variation price" type="number" min="0" value={value.price} onChange={(event) => updateVariant(index, { price: Number(event.target.value) })} /></td>
                            <td className="sp-center">
                              <button type="button" aria-label={`Popular ${value.name}`} aria-pressed={value.popular} className={`sp-star ${value.popular ? "on" : ""}`} onClick={() => updateVariant(index, { popular: !value.popular })}><Star aria-hidden="true" /></button>
                            </td>
                            <td className="sp-center">
                              <button type="button" role="switch" aria-checked={value.active} aria-label={`Status ${value.name}`} className={`sp-switch ${value.active ? "on" : ""}`} onClick={() => updateVariant(index, { active: !value.active })}><span /></button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="sp-bottom-grid">
                  <div className="sp-box">
                    <h3 className="sp-with-info">Bulk Price Update <Info aria-hidden="true" /></h3>
                    <div className="sp-bulk-row">
                      <label className="sp-field"><span>Update By</span><select value={updateBy} onChange={(event) => setUpdateBy(event.target.value)}><option>Percentage</option><option>Amount</option></select></label>
                      <label className="sp-field"><span>Change <em>*</em></span><span className="sp-change"><input type="number" min="0" value={change} onChange={(event) => setChange(event.target.value)} /><b>{updateBy === "Percentage" ? "%" : "₹"}</b></span></label>
                    </div>
                    <div className="sp-radio-row">
                      <label><input type="radio" name="bulk-direction" checked={direction === "increase"} onChange={() => setDirection("increase")} /> Increase Price</label>
                      <label><input type="radio" name="bulk-direction" checked={direction === "decrease"} onChange={() => setDirection("decrease")} /> Decrease Price</label>
                    </div>
                    <button type="button" className="sp-outline sp-apply" onClick={applyBulkUpdate}>Apply</button>
                  </div>
                  <div className="sp-box">
                    <h3>Price Settings</h3>
                    {PRICE_SETTINGS.map((label, index) => (
                      <label className="sp-setting" key={label}>
                        <input type="checkbox" checked={priceSettings[index]} onChange={() => togglePriceSetting(index)} />
                        <span>{label}</span><Info aria-hidden="true" />
                      </label>
                    ))}
                  </div>
                </div>
              </>
            )}

            {tab === "Taxes & Charges" && (
              <div className="sp-box">
                <h3>Taxes &amp; Charges</h3>
                <label className="sp-field"><span>GST rate (%)</span><input type="number" min="0" max="100" value={draft.taxRate ?? 18} onChange={(event) => setDraft({ ...draft, taxRate: Number(event.target.value) })} /></label>
                <label className="sp-setting">
                  <input type="checkbox" checked={priceSettings[2]} onChange={() => togglePriceSetting(2)} />
                  <span>Price includes tax</span><Info aria-hidden="true" />
                </label>
              </div>
            )}

            {tab === "Branch Pricing" && (
              <div className="sp-box">
                <h3>Branch Pricing</h3>
                {BRANCHES.map((branch) => (
                  <div className="sp-branch-row" key={branch}>
                    <span>{branch}</span>
                    <span className="sp-price">{money(draft.price)}</span>
                  </div>
                ))}
                <p className="sp-note">Branch overrides follow the base price until a branch-specific price is set.</p>
              </div>
            )}

            {tab === "More Settings" && (
              <div className="sp-box">
                <h3>More Settings</h3>
                <label className="sp-setting">
                  <input type="checkbox" checked={priceSettings[3]} onChange={() => togglePriceSetting(3)} />
                  <span>Allow custom price at billing (POS)</span><Info aria-hidden="true" />
                </label>
                <p className="sp-note">Service ID: {draft.code || `SERV-${String(draft.id).padStart(3, "0")}`}</p>
              </div>
            )}

            <footer className="sp-detail-footer">
              <button type="button" className="sp-cancel" onClick={resetDraft} disabled={!dirty}>Cancel</button>
              <button type="submit" className="sp-save">Save Changes</button>
            </footer>
          </form>
        </section>
      </div>

      {modalOpen && (
        <AddServiceModal
          onClose={() => setModalOpen(false)}
          onSave={saveNewService}
        />
      )}
      {toast && <div className="sp-toast" role="status">{toast}</div>}
    </div>
  );
}

export default ServicesPricePage;
