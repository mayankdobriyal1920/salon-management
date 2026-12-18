"use client";
/* eslint-disable @next/next/no-img-element -- bundle thumbnails are static assets */

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Boxes,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Eye,
  Filter,
  GripVertical,
  Info,
  MoreVertical,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { ServicesPageHeader } from "./services-subnav";
import AddBundleModal, { type NewBundleValues } from "./add-bundle-modal";
import "../../styles/services-bundles.css";

interface BundleLine {
  name: string;
  duration: number;
  price: number;
}

interface Bundle {
  id: number;
  name: string;
  code: string;
  cat: number;
  price: number;
  lines: BundleLine[];
  media: string[];
  description: string;
  active: boolean;
  online: boolean;
  validity?: string;
  bookingType?: string;
  maxBookings?: string;
  pricingOptions?: [boolean, boolean, boolean];
  staff?: boolean;
}

const STORAGE_KEY = "salondesk.bundles.v1";
const CATS = ["Hair", "Skin", "Bridal", "Wellness", "Grooming"];
const CAT_LABELS = CATS.map((name) => `${name} Bundle`);
const ROWS_OPTIONS = [8, 12, 24];
const TABS = ["Basic Details", "Bundle Services", "Pricing & Discounts", "More Settings"] as const;
type BundleTab = (typeof TABS)[number];

const POOL: BundleLine[] = [
  { name: "Hair Styling (Bridal)", duration: 60, price: 1499 },
  { name: "Bridal Makeup", duration: 90, price: 1999 },
  { name: "Facial – Instant Glow", duration: 60, price: 1199 },
  { name: "Threading (Brows & Upper Lip)", duration: 15, price: 299 },
  { name: "Hair Spa – Nourishing", duration: 45, price: 899 },
  { name: "Haircut", duration: 30, price: 499 },
  { name: "Hair Colour", duration: 90, price: 1542 },
  { name: "Blow Dry", duration: 30, price: 399 },
  { name: "Hair Mask", duration: 30, price: 1040 },
  { name: "Facial", duration: 60, price: 1899 },
  { name: "Skin Polish", duration: 45, price: 1730 },
  { name: "Face Clean-up", duration: 30, price: 599 },
  { name: "De-Tan Facial", duration: 45, price: 1199 },
  { name: "Brightening Mask", duration: 30, price: 789 },
  { name: "Beard Trim", duration: 20, price: 299 },
  { name: "Scalp Massage", duration: 20, price: 678 },
  { name: "Body Massage", duration: 60, price: 1299 },
  { name: "Foot Spa", duration: 30, price: 659 },
  { name: "Head Massage", duration: 20, price: 394 },
  { name: "Party Makeup", duration: 60, price: 1478 },
];

function codeFor(id: number): string {
  return `BND-${String(id).padStart(3, "0")}`;
}

function buildInitial(): Bundle[] {
  const names = ["Bridal Glow Package", "Salon Makeover Combo", "Hair Care Combo", "Skin Rejuvenation Package", "Detan & Brightening Combo", "Grooming Essentials (Basic)", "Relax & Refresh Package", "Complete Makeover Combo"];
  const cats = [2, 0, 0, 1, 1, 4, 3, 0];
  const prices = [4999, 2499, 1999, 3999, 2199, 1299, 1999, 3499];
  const lineSets = [[0, 1, 2, 3, 4], [5, 6, 4], [5, 4, 8], [9, 10, 2, 3], [12, 13, 11], [5, 14, 15], [16, 17, 18], [5, 4, 2, 3, 19]];
  return names.map((name, index) => ({
    id: index + 1,
    name,
    code: codeFor(index + 1),
    cat: cats[index],
    price: prices[index],
    lines: lineSets[index].map((key) => ({ ...POOL[key] })),
    media: [`/services/bundle-${index}.png`],
    description: index === 0 ? "Complete bridal prep package for a radiant look on your special day." : "",
    active: true,
    online: true,
  }));
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function totalOf(lines: BundleLine[]): number {
  return lines.reduce((sum, line) => sum + Number(line.price || 0), 0);
}

function savingsOf(bundle: Bundle): { amount: number; percent: number } {
  const total = totalOf(bundle.lines);
  const amount = Math.max(0, total - bundle.price);
  return { amount, percent: total ? Math.round((amount / total) * 100) : 0 };
}

function ServicesBundlesPage() {
  const [bundles, setBundles] = useState<Bundle[]>(buildInitial);
  const [selectedId, setSelectedId] = useState(1);
  const [draft, setDraft] = useState<Bundle>(() => clone(buildInitial()[0]));
  const [rail, setRail] = useState(0);
  const [category, setCategory] = useState("All Categories");
  const [query, setQuery] = useState("");
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [tab, setTab] = useState<BundleTab>("Basic Details");
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        const parsed = stored ? (JSON.parse(stored) as Bundle[]) : null;
        if (active && Array.isArray(parsed) && parsed.length) {
          setBundles(parsed);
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

  function persist(next: Bundle[]) {
    setBundles(next);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }

  const matching = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bundles.filter((bundle) =>
      (rail === 0 || bundle.cat === rail - 1) &&
      (category === "All Categories" || CAT_LABELS[bundle.cat] === category) &&
      (!q || `${bundle.name} ${bundle.code} ${CAT_LABELS[bundle.cat]}`.toLowerCase().includes(q))
    );
  }, [bundles, rail, category, query]);

  const totalPages = Math.max(1, Math.ceil(matching.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = matching.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const selected = bundles.find((bundle) => bundle.id === selectedId) ?? null;
  const dirty = selected ? JSON.stringify(selected) !== JSON.stringify(draft) : false;
  const allChecked = paged.length > 0 && paged.every((bundle) => checked.has(bundle.id));

  function select(bundle: Bundle) {
    setSelectedId(bundle.id);
    setDraft(clone(bundle));
    setTab("Basic Details");
    setMenuFor(null);
  }

  function resetDraft() {
    if (selected) setDraft(clone(selected));
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.name.trim() || !(draft.price >= 0)) {
      showToast("Check the bundle name and price.");
      return;
    }
    const next = bundles.map((bundle) => (bundle.id === draft.id ? { ...clone(draft), name: draft.name.trim() } : bundle));
    persist(next);
    showToast("Bundle saved in this browser.");
  }

  function saveNewBundle(values: NewBundleValues) {
    const id = Math.max(0, ...bundles.map((bundle) => bundle.id)) + 1;
    const entry: Bundle = {
      id,
      name: values.name,
      code: values.code,
      cat: values.category,
      price: values.price,
      lines: values.lines.filter((line) => line.included).map((line) => ({ name: line.name, duration: line.duration, price: line.price })),
      media: values.media.length ? values.media : [`/services/bundle-${(id - 1) % 8}.png`],
      description: values.description,
      active: values.active,
      online: values.online,
      validity: values.validity,
      bookingType: values.bookingType,
      maxBookings: values.maxBookings,
      pricingOptions: [...values.pricingOptions] as Bundle["pricingOptions"],
      staff: values.staff,
    };
    persist([...bundles, entry]);
    setRail(0);
    setCategory("All Categories");
    setQuery("");
    setPage(1);
    setSelectedId(id);
    setDraft(clone(entry));
    setModalOpen(false);
    showToast("New bundle created.");
  }

  function duplicate(bundle: Bundle) {
    const id = Math.max(0, ...bundles.map((item) => item.id)) + 1;
    const copy = { ...clone(bundle), id, name: `${bundle.name} (Copy)`, code: codeFor(id) };
    persist([...bundles, copy]);
    select(copy);
    showToast("Bundle duplicated.");
  }

  function remove(bundle: Bundle) {
    if (!window.confirm(`Delete bundle ${bundle.name || "Untitled"}?`)) return;
    const next = bundles.filter((item) => item.id !== bundle.id);
    persist(next);
    if (selectedId === bundle.id && next.length) select(next[0]);
    setChecked((prev) => { const copySet = new Set(prev); copySet.delete(bundle.id); return copySet; });
    showToast("Bundle deleted.");
  }

  function addLine() {
    const line = { ...POOL[draft.lines.length % POOL.length] };
    setDraft({ ...draft, lines: [...draft.lines, line] });
  }

  function updateLine(index: number, patch: Partial<BundleLine>) {
    setDraft((current) => ({
      ...current,
      lines: current.lines.map((line, i) => (i === index ? { ...line, ...patch } : line)),
    }));
  }

  const total = totalOf(draft.lines);
  const savings = savingsOf(draft);

  return (
    <div className="services-page">
      <ServicesPageHeader
        title="Services & Pricing"
        subtitle="Create, organize and manage salon services, pricing, duration and staff assignment."
        actionLabel="Add Bundle"
        onAction={() => setModalOpen(true)}
      />

      <div className="sb-workspace">
        {/* Rail --------------------------------------------------------- */}
        <nav className="sb-rail" aria-label="Bundle categories">
          {["All", ...CATS].map((name, index) => (
            <button
              key={name}
              type="button"
              className={rail === index ? "active" : ""}
              onClick={() => { setRail(index); setCategory("All Categories"); setPage(1); }}
            >
              <span aria-hidden="true">{index === 0 ? <Boxes /> : index === 2 ? <Crown /> : <span>✦</span>}</span>
              {name} Bundles ({index === 0 ? bundles.length : bundles.filter((item) => item.cat === index - 1).length})
            </button>
          ))}
        </nav>

        {/* List --------------------------------------------------------- */}
        <section className="sb-list">
          <div className="sb-list-head">
            <h2>{rail === 0 ? "Service" : CATS[rail - 1]} Bundles ({matching.length})</h2>
            <p>Create combo packages by grouping multiple services with special pricing.</p>
          </div>
          <div className="sb-toolbar">
            <label className="sb-filter">
              <Filter aria-hidden="true" />
              <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} aria-label="Category">
                <option>All Categories</option>
                {CAT_LABELS.map((label) => <option key={label}>{label}</option>)}
              </select>
            </label>
            <label className="sb-search">
              <Search aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search bundles..." aria-label="Search bundles" />
            </label>
          </div>

          <div className="sb-table-wrap">
            <table className="sb-table">
              <thead>
                <tr>
                  <th className="sb-check">
                    <input type="checkbox" checked={allChecked} onChange={() => setChecked(allChecked ? new Set() : new Set(paged.map((item) => item.id)))} aria-label="Select page" />
                  </th>
                  <th>Bundle Name</th>
                  <th>Category</th>
                  <th>Services</th>
                  <th>Bundle Price (₹)</th>
                  <th>Savings</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {paged.map((bundle) => {
                  const saving = savingsOf(bundle);
                  return (
                    <tr key={bundle.id} className={selectedId === bundle.id ? "selected" : ""} onClick={() => select(bundle)}>
                      <td className="sb-check" onClick={(event) => event.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked.has(bundle.id)}
                          onChange={() => setChecked((prev) => {
                            const next = new Set(prev);
                            if (next.has(bundle.id)) next.delete(bundle.id);
                            else next.add(bundle.id);
                            return next;
                          })}
                          aria-label={`Select ${bundle.name}`}
                        />
                      </td>
                      <td>
                        <div className="sb-person">
                          <img src={bundle.media[0]} alt="" />
                          <strong>{bundle.name || "New Bundle"}</strong>
                        </div>
                      </td>
                      <td><span className="sb-category">{CATS[bundle.cat]}</span></td>
                      <td>{bundle.lines.length}</td>
                      <td className="sb-price">{money(bundle.price)}</td>
                      <td><span className="sb-saving">{saving.percent}%</span></td>
                      <td><span className={`sb-status ${bundle.active ? "active" : "inactive"}`}>{bundle.active ? "Active" : "Inactive"}</span></td>
                      <td className="sb-row-actions" onClick={(event) => event.stopPropagation()}>
                        <button
                          aria-label={`More actions for ${bundle.name}`}
                          aria-expanded={menuFor === bundle.id}
                          onClick={() => setMenuFor(menuFor === bundle.id ? null : bundle.id)}
                        ><MoreVertical aria-hidden="true" /></button>
                        {menuFor === bundle.id && (
                          <div className="sb-row-menu" role="menu">
                            <button role="menuitem" onClick={() => { setMenuFor(null); select(bundle); }}><Eye aria-hidden="true" /> View details</button>
                            <button role="menuitem" onClick={() => { setMenuFor(null); duplicate(bundle); }}><Copy aria-hidden="true" /> Duplicate</button>
                            <button role="menuitem" onClick={() => { setMenuFor(null); remove(bundle); }}><Trash2 aria-hidden="true" /> Delete</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {paged.length === 0 && <div className="sb-empty">No bundles found.</div>}
          </div>

          <footer className="sb-footer">
            <span>Showing {matching.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, matching.length)} of {matching.length} bundles</span>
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

        {/* Detail ------------------------------------------------------- */}
        <section className="sb-detail">
          <div className="sb-detail-head">
            <img src={draft.media[0]} alt="" />
            <div className="sb-detail-title">
              <div className="sb-title-row">
                <h2>{draft.name || "New Bundle"}</h2>
                <span className={`sb-status ${draft.active ? "active" : "inactive"}`}><span className="sb-dot" /> {draft.active ? "Active" : "Inactive"}</span>
              </div>
              <p>{CATS[draft.cat]} <span aria-hidden="true">•</span> Bundle ID: {draft.code || codeFor(draft.id)}</p>
            </div>
            <div className="sb-detail-actions">
              <button type="button" className="sb-preview" onClick={() => showToast("Preview is not available in this demo.")}><Eye aria-hidden="true" /> Preview</button>
              <button type="button" className="sb-icon" title="Duplicate bundle" aria-label="Duplicate bundle" onClick={() => duplicate(draft)}><Copy aria-hidden="true" /></button>
              <button type="button" className="sb-icon danger" title="Delete bundle" aria-label="Delete bundle" onClick={() => remove(draft)}><Trash2 aria-hidden="true" /></button>
            </div>
          </div>

          <nav className="sb-tabs" aria-label="Bundle details">
            {TABS.map((label) => (
              <button
                key={label}
                type="button"
                className={tab === label ? "active" : ""}
                aria-pressed={tab === label}
                onClick={() => setTab(label)}
              >
                {label}{label === "Bundle Services" ? ` (${draft.lines.length})` : ""}
              </button>
            ))}
          </nav>

          <form className="sb-detail-body" onSubmit={save}>
            {tab === "Basic Details" && (
              <>
                <div className="sb-form-grid">
                  <label className="sb-field"><span>Bundle Name <em>*</em></span><input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="e.g. Bridal Glow Package" required /></label>
                  <label className="sb-field"><span>Bundle Code</span><input value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value })} placeholder={codeFor(draft.id)} /></label>
                  <label className="sb-field">
                    <span>Category <em>*</em></span>
                    <span className="sb-select-wrap">
                      <Crown aria-hidden="true" />
                      <select value={draft.cat} onChange={(event) => setDraft({ ...draft, cat: Number(event.target.value) })}>
                        {CATS.map((label, index) => <option key={label} value={index}>{label}</option>)}
                      </select>
                    </span>
                  </label>
                </div>
                <label className="sb-field sb-description">
                  <span>Description</span>
                  <textarea maxLength={250} rows={3} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="Describe this bundle…" />
                  <small className="sb-counter">{draft.description.length}/250</small>
                </label>
              </>
            )}

            {tab === "Bundle Services" && (
              <div className="sb-card">
                <div className="sb-card-head">
                  <h3>Bundle Services ({draft.lines.length})</h3>
                  <button type="button" className="sb-outline" onClick={addLine}><Plus aria-hidden="true" /> Add Service</button>
                </div>
                <div className="sb-table-wrap">
                  <table className="sb-line-table">
                    <thead><tr><th>#</th><th>Service Name</th><th>Duration</th><th>Individual Price (₹)</th><th aria-label="Remove" /></tr></thead>
                    <tbody>
                      {draft.lines.map((line, index) => (
                        <tr key={`${line.name}-${index}`}>
                          <td className="sb-grip"><GripVertical aria-hidden="true" /> {index + 1}</td>
                          <td><input aria-label="Service name" value={line.name} onChange={(event) => updateLine(index, { name: event.target.value })} /></td>
                          <td><input aria-label="Service duration" type="number" min="0" value={line.duration} onChange={(event) => updateLine(index, { duration: Number(event.target.value) })} /></td>
                          <td><input aria-label="Service price" type="number" min="0" value={line.price} onChange={(event) => updateLine(index, { price: Number(event.target.value) })} /></td>
                          <td>
                            <button type="button" aria-label={`Remove ${line.name}`} onClick={() => setDraft({ ...draft, lines: draft.lines.filter((_, i) => i !== index) })}>
                              <Trash2 aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="sb-total-row"><span>Total (Individual)</span><strong>{money(total)}</strong></div>
              </div>
            )}

            {tab === "Pricing & Discounts" && (
              <div className="sb-pricing">
                <div className="sb-card">
                  <h3 className="sb-with-info">Bundle Pricing <Info aria-hidden="true" /></h3>
                  <div className="sb-price-row">
                    <div><span>Total (Individual)</span><strong>{money(total)}</strong></div>
                    <label className="sb-field"><span>Bundle Price <em>*</em></span><input type="number" min="0" value={draft.price} onChange={(event) => setDraft({ ...draft, price: Number(event.target.value) })} /></label>
                    <div><span>Savings</span><strong className="sb-saving">{money(savings.amount)} ({savings.percent}%)</strong></div>
                  </div>
                </div>
                <div className="sb-card">
                  <h3>Discount Summary</h3>
                  <p className="sb-note">Savings are calculated against the combined individual price of all bundle services.</p>
                  <div className="sb-summary-row"><span>Services</span><strong>{draft.lines.length}</strong></div>
                  <div className="sb-summary-row"><span>Individual total</span><strong>{money(total)}</strong></div>
                  <div className="sb-summary-row"><span>Bundle price</span><strong>{money(draft.price)}</strong></div>
                  <div className="sb-summary-row"><span>Discount</span><strong className="sb-saving">{savings.percent}%</strong></div>
                </div>
              </div>
            )}

            {tab === "More Settings" && (
              <div className="sb-card">
                <h3>More Settings</h3>
                <label className="sb-setting"><input type="checkbox" checked={draft.active} onChange={() => setDraft({ ...draft, active: !draft.active })} /><span>Active (visible to customers)</span><Info aria-hidden="true" /></label>
                <label className="sb-setting"><input type="checkbox" checked={draft.online} onChange={() => setDraft({ ...draft, online: !draft.online })} /><span>Show in online booking</span><Info aria-hidden="true" /></label>
              </div>
            )}

            <footer className="sb-detail-footer">
              <button type="button" className="sb-cancel" onClick={resetDraft} disabled={!dirty}>Cancel</button>
              <button type="submit" className="sb-save">Save Bundle</button>
            </footer>
          </form>
        </section>
      </div>

      {modalOpen && (
        <AddBundleModal
          categories={CATS}
          serviceOptions={POOL.map((line, index) => ({
            ...line,
            included: true,
            image: `/services/newbundle-svc-${index % 5}.png`,
          }))}
          defaultCode={codeFor(Math.max(0, ...bundles.map((bundle) => bundle.id)) + 1)}
          onClose={() => setModalOpen(false)}
          onSave={saveNewBundle}
        />
      )}

      {toast && <div className="sb-toast" role="status">{toast}</div>}
    </div>
  );
}

export default ServicesBundlesPage;
