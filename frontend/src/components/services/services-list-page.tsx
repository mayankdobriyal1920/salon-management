"use client";
/* eslint-disable @next/next/no-img-element -- service thumbnails are static assets / local uploads */

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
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
import "../../styles/services-list.css";

/* ------------------------------------------------------------------ */
/* Types & sample data — mirrors SalonDesk Services & Pricing.png      */
/* ------------------------------------------------------------------ */

interface Variation {
  name: string;
  duration: number;
  price: number;
  popular: boolean;
  active: boolean;
}

export interface Service {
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

export const STORAGE_KEY = "salondesk-services-v1";
export const CATEGORIES = [
  "All Services", "Hair Services", "Skin & Beauty", "Spa & Wellness",
  "Nail Services", "Men's Grooming", "Packages", "Add-ons",
];
const CATEGORY_COUNTS = [48, 12, 9, 6, 5, 7, 4, 5];
const ROWS_OPTIONS = [8, 12, 24];
const TABS = ["Basic Details", "Pricing & Variations", "Staff & Resources", "Online Booking", "More Settings"] as const;
type DetailTab = (typeof TABS)[number];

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
    ["Back Massage", 3, 30, 999], ["Aromatherapy", 3, 60, 1999], ["Scalp Massage", 3, 30, 899],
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

export const INITIAL_SERVICES = buildInitialServices();

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

function ServicesListPage() {
  const [services, setServices] = useState<Service[]>(INITIAL_SERVICES);
  const [selectedId, setSelectedId] = useState(1);
  const [categoryFilter, setCategoryFilter] = useState(0);
  const [query, setQuery] = useState("");
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [gridView, setGridView] = useState(false);
  const [tab, setTab] = useState<DetailTab>("Basic Details");
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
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

  function persist(next: Service[]) {
    setServices(next);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const matching = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((service) =>
      (categoryFilter === 0 || service.category === categoryFilter) &&
      (!q || `${service.name} ${CATEGORIES[service.category]}`.toLowerCase().includes(q))
    );
  }, [services, categoryFilter, query]);

  const totalPages = Math.max(1, Math.ceil(matching.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = matching.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const current = services.find((service) => service.id === selectedId) ?? null;

  function update(id: number, patch: Partial<Service>) {
    persist(services.map((service) => (service.id === id ? { ...service, ...patch } : service)));
  }

  function select(service: Service) {
    setSelectedId(service.id);
    setTab("Basic Details");
    setMenuFor(null);
  }

  function saveNewService(values: NewServiceValues) {
    const id = Math.max(0, ...services.map((s) => s.id)) + 1;
    const entry: Service = {
      id,
      name: values.name,
      category: values.category,
      duration: values.duration,
      price: values.price,
      active: values.active,
      type: values.type,
      description: values.description,
      photo: values.photo,
      media: values.media,
      variants: values.variants.map((value) => ({ ...value })),
      settings: [...values.settings] as Service["settings"],
      code: values.code,
      staff: values.staff,
      resource: values.resource,
      buffer: values.buffer,
      notice: values.notice,
      seo: values.seo,
      keywords: values.keywords,
    };
    persist([...services, entry]);
    setSelectedId(id);
    setCategoryFilter(0);
    setQuery("");
    setPage(1);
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
    setChecked((prev) => { const copySet = new Set(prev); copySet.delete(service.id); return copySet; });
    showToast("Service deleted.");
  }

  function updateVariant(index: number, patch: Partial<Variation>) {
    if (!current) return;
    const variants = current.variants.map((value, i) => (i === index ? { ...value, ...patch } : value));
    update(current.id, { variants });
  }

  function addVariant() {
    if (!current) return;
    update(current.id, { variants: [...current.variants, variant("New Variation", 30, 499)] });
  }

  function onMediaChange(event: ChangeEvent<HTMLInputElement>) {
    if (!current) return;
    const files = Array.from(event.target.files ?? []).slice(0, 5 - current.media.length);
    let pending = files.length;
    if (!pending) return;
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        update(current.id, { media: [...current.media.slice(0, 5), String(reader.result)] });
        if (--pending === 0) showToast("Images added.");
      };
      reader.readAsDataURL(file);
    });
  }

  const allChecked = paged.length > 0 && paged.every((service) => checked.has(service.id));

  return (
    <div className="services-page">
      <ServicesPageHeader
        title="Services & Pricing"
        subtitle="Create, organize and manage salon services, pricing, duration and staff assignment."
        actionLabel="Add Service"
        onAction={() => setModalOpen(true)}
      />

      <div className="sl-workspace">
        {/* Catalog ----------------------------------------------------- */}
        <section className="sl-catalog">
          <div className="sl-toolbar">
            <button
              type="button"
              className="sl-filter-btn"
              aria-label="Clear filters"
              title="Clear filters"
              onClick={() => { setCategoryFilter(0); setQuery(""); setPage(1); }}
            >
              <Filter aria-hidden="true" />
            </button>
            <label className="sl-select-wrap">
              <select
                value={categoryFilter}
                onChange={(event) => { setCategoryFilter(Number(event.target.value)); setPage(1); }}
                aria-label="Filter by category"
              >
                {CATEGORIES.map((name, index) => <option key={name} value={index}>{index === 0 ? "All Categories" : name}</option>)}
              </select>
            </label>
            <label className="sl-search">
              <Search aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => { setQuery(event.target.value); setPage(1); }}
                placeholder="Search services..."
                aria-label="Search services"
              />
            </label>
            <div className="sl-view-toggle">
              <button type="button" className={!gridView ? "active" : ""} onClick={() => setGridView(false)} aria-label="List view" title="List view"><List aria-hidden="true" /></button>
              <button type="button" className={gridView ? "active" : ""} onClick={() => setGridView(true)} aria-label="Grid view" title="Grid view"><Grid2X2 aria-hidden="true" /></button>
            </div>
          </div>

          <div className="sl-catalog-body">
            <nav className="sl-categories" aria-label="Service categories">
              {CATEGORIES.map((name, index) => (
                <button
                  key={name}
                  type="button"
                  className={categoryFilter === index ? "active" : ""}
                  onClick={() => { setCategoryFilter(index); setPage(1); }}
                >
                  <span className="sl-cat-icon" aria-hidden="true">
                    {index === 0 ? <Grid2X2 /> : index === 1 ? <Star /> : index === 6 ? <span className="sl-glyph">🎁</span> : index === 7 ? <Plus /> : <span className="sl-glyph">✦</span>}
                  </span>
                  {name} <small>({CATEGORY_COUNTS[index]})</small>
                </button>
              ))}
            </nav>

            <div className="sl-table-area">
              {!gridView ? (
                <table className="sl-table">
                  <thead>
                    <tr>
                      <th className="sl-check">
                        <input
                          type="checkbox"
                          checked={allChecked}
                          onChange={() => setChecked(allChecked ? new Set() : new Set(paged.map((s) => s.id)))}
                          aria-label="Select page"
                        />
                      </th>
                      <th>Service Name</th>
                      <th>Duration</th>
                      <th>Price (₹)</th>
                      <th>Status</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {paged.map((service) => (
                      <tr key={service.id} className={selectedId === service.id ? "selected" : ""} onClick={() => select(service)}>
                        <td className="sl-check" onClick={(event) => event.stopPropagation()}>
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
                          <div className="sl-person">
                            <img src={service.photo} alt="" />
                            <div><strong>{service.name}</strong><small>{CATEGORIES[service.category]}</small></div>
                          </div>
                        </td>
                        <td>{service.duration} min</td>
                        <td className="sl-price">{money(service.price)}</td>
                        <td><span className={`sl-status ${service.active ? "active" : "inactive"}`}>{service.active ? "Active" : "Inactive"}</span></td>
                        <td className="sl-row-actions" onClick={(event) => event.stopPropagation()}>
                          <button
                            aria-label={`More actions for ${service.name}`}
                            aria-expanded={menuFor === service.id}
                            onClick={() => setMenuFor(menuFor === service.id ? null : service.id)}
                          >
                            <MoreVertical aria-hidden="true" />
                          </button>
                          {menuFor === service.id && (
                            <div className="sl-row-menu" role="menu">
                              <button role="menuitem" onClick={() => { setMenuFor(null); select(service); }}><Eye aria-hidden="true" /> View details</button>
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
                <div className="sl-grid-view">
                  {paged.map((service) => (
                    <button key={service.id} type="button" className={selectedId === service.id ? "selected" : ""} onClick={() => select(service)}>
                      <img src={service.photo} alt="" />
                      <strong>{service.name}</strong>
                      <small>{CATEGORIES[service.category]}</small>
                      <span>{service.duration} min · {money(service.price)}</span>
                    </button>
                  ))}
                </div>
              )}
              {paged.length === 0 && <div className="sl-empty">No services found.</div>}
            </div>
          </div>

          <footer className="sl-footer">
            <span>Showing {matching.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, matching.length)} of {matching.length} services</span>
            <div className="sl-pager">
              <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
                <button key={number} type="button" className={number === currentPage ? "active" : ""} onClick={() => setPage(number)}>{number}</button>
              ))}
              <button type="button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
            </div>
            <label className="sl-rows">
              Rows per page:
              <select value={rowsPerPage} onChange={(event) => { setRowsPerPage(Number(event.target.value)); setPage(1); }}>
                {ROWS_OPTIONS.map((option) => <option key={option}>{option}</option>)}
              </select>
            </label>
          </footer>
        </section>

        {/* Detail ------------------------------------------------------ */}
        <section className="sl-detail">
          {current ? (
            <>
              <div className="sl-detail-head">
                <img src={current.photo} alt="" />
                <div className="sl-detail-title">
                  <div className="sl-title-row">
                    <h2>{current.name}</h2>
                    <span className={`sl-status ${current.active ? "active" : "inactive"}`}>{current.active ? "Active" : "Inactive"}</span>
                  </div>
                  <p>{CATEGORIES[current.category]} <span aria-hidden="true">•</span> Service ID: SERV-{String(current.id).padStart(3, "0")}</p>
                </div>
                <div className="sl-detail-actions">
                  <button type="button" className="sl-preview" onClick={() => showToast("Preview is not available in this demo.")}><Eye aria-hidden="true" /> Preview</button>
                  <button type="button" className="sl-icon" title="Duplicate service" aria-label="Duplicate service" onClick={() => duplicate(current)}><Copy aria-hidden="true" /></button>
                  <button type="button" className="sl-icon danger" title="Delete service" aria-label="Delete service" onClick={() => remove(current)}><Trash2 aria-hidden="true" /></button>
                </div>
              </div>

              <nav className="sl-tabs" aria-label="Service details">
                {TABS.map((label) => (
                  <button key={label} type="button" className={tab === label ? "active" : ""} aria-pressed={tab === label} onClick={() => setTab(label)}>{label}</button>
                ))}
              </nav>

              <div className="sl-detail-body">
                {tab === "Basic Details" && (
                  <>
                    <div className="sl-form-grid">
                      <label className="sl-field"><span>Service Name <em>*</em></span><input value={current.name} onChange={(event) => update(current.id, { name: event.target.value })} /></label>
                      <div className="sl-duration">
                        <label className="sl-field"><span>Duration <em>*</em></span><input type="number" min="0" value={current.duration} onChange={(event) => update(current.id, { duration: Number(event.target.value) })} /></label>
                        <label className="sl-field"><span>&nbsp;</span><select defaultValue="minutes" aria-label="Duration unit"><option>minutes</option></select></label>
                      </div>
                      <label className="sl-field">
                        <span>Category <em>*</em></span>
                        <select value={current.category} onChange={(event) => update(current.id, { category: Number(event.target.value) })}>
                          {CATEGORIES.slice(1).map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
                        </select>
                      </label>
                      <fieldset className="sl-field sl-type">
                        <legend>Service Type</legend>
                        <div>
                          {(["Single Service", "Add-on", "Package"] as Service["type"][]).map((type) => (
                            <label key={type} className="sl-radio">
                              <input type="radio" name="serviceType" checked={current.type === type} onChange={() => update(current.id, { type })} />
                              {type}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    </div>

                    <div className="sl-status-control">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={current.active}
                        aria-label="Service status"
                        className={`sl-switch ${current.active ? "on" : ""}`}
                        onClick={() => update(current.id, { active: !current.active })}
                      >
                        <span />
                      </button>
                      <strong>{current.active ? "Active" : "Inactive"}</strong>
                      <small>(Visible to customers)</small>
                    </div>

                    <label className="sl-field sl-description">
                      <span>Description</span>
                      <textarea rows={3} value={current.description} onChange={(event) => update(current.id, { description: event.target.value })} placeholder="Describe this service…" />
                    </label>

                    <div className="sl-card sl-variations">
                      <div className="sl-card-head">
                        <h3>Pricing &amp; Variations</h3>
                        <button type="button" className="sl-add-variation" onClick={addVariant}><Plus aria-hidden="true" /> Add Variation</button>
                      </div>
                      <div className="sl-table-wrap">
                        <table className="sl-variation-table">
                          <thead>
                            <tr><th>Variation</th><th>Duration</th><th>Price (₹)</th><th className="sl-center">Popular</th><th className="sl-center">Status</th></tr>
                          </thead>
                          <tbody>
                            {current.variants.map((value, index) => (
                              <tr key={`${value.name}-${index}`}>
                                <td><input aria-label="Variation name" value={value.name} onChange={(event) => updateVariant(index, { name: event.target.value })} /></td>
                                <td><input aria-label="Variation duration" type="number" min="0" value={value.duration} onChange={(event) => updateVariant(index, { duration: Number(event.target.value) })} /></td>
                                <td><input aria-label="Variation price" type="number" min="0" value={value.price} onChange={(event) => updateVariant(index, { price: Number(event.target.value) })} /></td>
                                <td className="sl-center">
                                  <button type="button" aria-label={`Popular ${value.name}`} aria-pressed={value.popular} className={`sl-star ${value.popular ? "on" : ""}`} onClick={() => updateVariant(index, { popular: !value.popular })}>
                                    <Star aria-hidden="true" />
                                  </button>
                                </td>
                                <td className="sl-center">
                                  <button type="button" role="switch" aria-checked={value.active} aria-label={`Status ${value.name}`} className={`sl-switch ${value.active ? "on" : ""}`} onClick={() => updateVariant(index, { active: !value.active })}><span /></button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="sl-bottom-grid">
                      <div className="sl-card sl-media">
                        <h3>Service Media</h3>
                        <div className="sl-media-list">
                          {current.media.map((src, index) => (
                            <span className="sl-media-item" key={`${src}-${index}`}><img src={src} alt="" /></span>
                          ))}
                          {current.media.length < 5 && (
                            <label className="sl-add-image">
                              <Plus aria-hidden="true" />
                              <span>Add Images<small>(Up to 5)</small></span>
                              <input type="file" accept="image/*" multiple onChange={onMediaChange} aria-label="Add images" />
                            </label>
                          )}
                        </div>
                      </div>
                      <div className="sl-card sl-settings">
                        <h3>Service Settings</h3>
                        {([
                          "Allow online booking", "Show in customer app",
                          "Require staff assignment", "Include in membership",
                        ] as const).map((label, index) => (
                          <label className="sl-setting" key={label}>
                            <input
                              type="checkbox"
                              checked={current.settings[index]}
                              onChange={() => {
                                const settings = [...current.settings] as Service["settings"];
                                settings[index] = !settings[index];
                                update(current.id, { settings });
                              }}
                            />
                            <span>{label}</span>
                            <Info aria-hidden="true" />
                          </label>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {tab === "Pricing & Variations" && (
                  <div className="sl-card">
                    <div className="sl-card-head"><h3>Base Price</h3></div>
                    <div className="sl-form-grid">
                      <label className="sl-field"><span>Base price (₹) <em>*</em></span><input type="number" min="0" value={current.price} onChange={(event) => update(current.id, { price: Number(event.target.value) })} /></label>
                      <label className="sl-field"><span>Duration (min)</span><input type="number" min="0" value={current.duration} onChange={(event) => update(current.id, { duration: Number(event.target.value) })} /></label>
                    </div>
                    <p className="sl-note">{current.variants.filter((value) => value.active).length} active variations are available for booking.</p>
                  </div>
                )}

                {tab === "Staff & Resources" && (
                  <div className="sl-card">
                    <h3>Staff &amp; Resources</h3>
                    <label className="sl-setting">
                      <input type="checkbox" checked={current.settings[2]} onChange={() => {
                        const settings = [...current.settings] as Service["settings"];
                        settings[2] = !settings[2];
                        update(current.id, { settings });
                      }} />
                      <span>Require staff assignment</span><Info aria-hidden="true" />
                    </label>
                    <p className="sl-note">Staff assignments are managed from Staff &amp; Attendance.</p>
                  </div>
                )}

                {tab === "Online Booking" && (
                  <div className="sl-card">
                    <h3>Online Booking</h3>
                    {["Allow online booking", "Show in customer app"].map((label, index) => (
                      <label className="sl-setting" key={label}>
                        <input type="checkbox" checked={current.settings[index]} onChange={() => {
                          const settings = [...current.settings] as Service["settings"];
                          settings[index] = !settings[index];
                          update(current.id, { settings });
                        }} />
                        <span>{label}</span><Info aria-hidden="true" />
                      </label>
                    ))}
                  </div>
                )}

                {tab === "More Settings" && (
                  <div className="sl-card">
                    <h3>More Settings</h3>
                    <label className="sl-setting">
                      <input type="checkbox" checked={current.settings[3]} onChange={() => {
                        const settings = [...current.settings] as Service["settings"];
                        settings[3] = !settings[3];
                        update(current.id, { settings });
                      }} />
                      <span>Include in membership</span><Info aria-hidden="true" />
                    </label>
                    <p className="sl-note">Service ID: SERV-{String(current.id).padStart(3, "0")}</p>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="sl-empty">Select a service to view its details.</div>
          )}
        </section>
      </div>

      {modalOpen && (
        <AddServiceModal
          defaultCode={`SERV-${String(Math.max(0, ...services.map((s) => s.id)) + 1).padStart(3, "0")}`}
          onClose={() => setModalOpen(false)}
          onSave={saveNewService}
        />
      )}

      {toast && <div className="sl-toast" role="status">{toast}</div>}
    </div>
  );
}

export default ServicesListPage;
