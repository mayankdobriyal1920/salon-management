"use client";
/* eslint-disable @next/next/no-img-element -- add-on thumbnails are static assets / local uploads */

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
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
  Scissors,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { ServicesPageHeader } from "./services-subnav";
import AddAddonModal, { type NewAddonValues } from "./add-addon-modal";
import "../../styles/services-addons.css";

interface Addon {
  id: number;
  name: string;
  code: string;
  cat: number;
  price: number;
  min: number;
  active: boolean;
  description: string;
  media: string[];
  /** online booking, customer app, popular, multiple services */
  settings: [boolean, boolean, boolean, boolean];
  links: number[];
}

const STORAGE_KEY = "salondesk.addons.v1";
const CATS = ["Hair", "Skin", "Nail", "Spa"];
const CAT_LABELS = CATS.map((name) => `${name} Add-on`);
const SERVICE_NAMES = ["Haircut", "Hair Colour", "Beard Trim", "Facial", "Hair Spa", "Manicure", "Pedicure", "De-Tan Facial"];
const SETTING_LABELS = ["Show in online booking", "Show in customer app", "Mark as popular", "Allow with multiple services"];
const ROWS_OPTIONS = [8, 12, 24];
const TABS = ["Basic Details", "Applicable Services", "More Settings"] as const;
type AddonTab = (typeof TABS)[number];

const photo = (index: number) => `/services/addon-${index}.png`;
const codeFor = (id: number) => `ADD-${String(id).padStart(3, "0")}`;

function entry(
  id: number, name: string, cat: number, price: number, min: number,
  pic: number | null, description = "", links: number[] = []
): Addon {
  return {
    id, name, code: codeFor(id), cat, price, min, active: true, description,
    media: pic === null ? [] : [photo(pic)],
    settings: [true, true, false, true],
    links,
  };
}

const INITIAL_ADDONS: Addon[] = [
  entry(1, "Hair Serum", 0, 299, 10, 0, "Nourishing hair serum for shine, smoothness and frizz control.", [0, 1, 4]),
  entry(2, "Scalp Massage", 0, 399, 15, 1, "Relaxing massage for the scalp.", [0, 4]),
  entry(3, "Hair Spa Booster", 0, 599, 20, 2, "An extra conditioning treatment for hair spa services.", [4, 6]),
  entry(4, "Keratin Supplement", 0, 799, 15, 3, "Keratin supplement for smoother hair.", [1, 4]),
  entry(5, "Heat Protection", 0, 249, 5, 4, "Protective spray applied before heat styling.", [0, 1]),
  entry(6, "Face Clean-up", 1, 699, 20, 5, "Gentle cleansing and exfoliation.", [3, 7]),
  entry(7, "De-Tan Add-on", 1, 499, 15, 6, "A targeted de-tan treatment.", [3, 7]),
  entry(8, "Brightening Mask", 1, 799, 20, 7, "A brightening facial mask.", [3, 7]),
  entry(9, "Nail Art", 2, 199, 10, null, "Creative nail art designs."),
  entry(10, "Cuticle Care", 2, 149, 10, null, "Cuticle shaping and conditioning."),
  entry(11, "Aroma Oil", 3, 299, 10, null, "Aromatic oil for relaxation."),
  entry(12, "Hot Towel", 3, 199, 5, null, "Hot towel therapy for comfort."),
];

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function ServicesAddonsPage() {
  const [addons, setAddons] = useState<Addon[]>(INITIAL_ADDONS);
  const [selectedId, setSelectedId] = useState(1);
  const [draft, setDraft] = useState<Addon>(() => clone(INITIAL_ADDONS[0]));
  const [rail, setRail] = useState(0);
  const [category, setCategory] = useState("All Categories");
  const [query, setQuery] = useState("");
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [gridView, setGridView] = useState(false);
  const [tab, setTab] = useState<AddonTab>("Basic Details");
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        const parsed = stored ? (JSON.parse(stored) as Addon[]) : null;
        if (active && Array.isArray(parsed) && parsed.length) {
          setAddons(parsed);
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

  function persist(next: Addon[]) {
    setAddons(next);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }

  const matching = useMemo(() => {
    const q = query.trim().toLowerCase();
    return addons.filter((item) =>
      (rail === 0 || item.cat === rail - 1) &&
      (category === "All Categories" || CAT_LABELS[item.cat] === category) &&
      (!q || `${item.name} ${item.code} ${CAT_LABELS[item.cat]}`.toLowerCase().includes(q))
    );
  }, [addons, rail, category, query]);

  const totalPages = Math.max(1, Math.ceil(matching.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = matching.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const selected = addons.find((item) => item.id === selectedId) ?? null;
  const dirty = selected ? JSON.stringify(selected) !== JSON.stringify(draft) : false;
  const allChecked = paged.length > 0 && paged.every((item) => checked.has(item.id));

  function select(item: Addon) {
    setSelectedId(item.id);
    setDraft(clone(item));
    setTab("Basic Details");
    setMenuFor(null);
  }

  function resetDraft() {
    if (selected) setDraft(clone(selected));
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.name.trim() || !(draft.price >= 0) || !(draft.min > 0)) {
      showToast("Check the name, price and duration.");
      return;
    }
    const next = addons.map((item) => (item.id === draft.id ? { ...clone(draft), name: draft.name.trim() } : item));
    persist(next);
    showToast("Add-on saved in this browser.");
  }

  function saveNewAddon(values: NewAddonValues) {
    const id = Math.max(0, ...addons.map((item) => item.id)) + 1;
    const entryValue: Addon = {
      id,
      name: values.name,
      code: values.code || codeFor(id),
      cat: values.category,
      price: values.price,
      min: values.duration,
      active: values.active,
      description: values.description,
      media: values.media,
      settings: [...values.settings] as Addon["settings"],
      links: [...values.links],
    };
    persist([...addons, entryValue]);
    setRail(0);
    setCategory("All Categories");
    setQuery("");
    setPage(1);
    setSelectedId(id);
    setDraft(clone(entryValue));
    setModalOpen(false);
    showToast("New add-on created.");
  }

  function duplicate(item: Addon) {
    const id = Math.max(0, ...addons.map((a) => a.id)) + 1;
    const copy = { ...clone(item), id, name: `${item.name} (Copy)`, code: codeFor(id) };
    persist([...addons, copy]);
    select(copy);
    showToast("Add-on duplicated.");
  }

  function remove(item: Addon) {
    if (!window.confirm(`Delete add-on ${item.name || "Untitled"}?`)) return;
    const next = addons.filter((a) => a.id !== item.id);
    persist(next);
    if (selectedId === item.id && next.length) select(next[0]);
    setChecked((prev) => { const copySet = new Set(prev); copySet.delete(item.id); return copySet; });
    showToast("Add-on deleted.");
  }

  function onMediaChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).slice(0, 5 - draft.media.length);
    files.forEach((file) => {
      if (!file.type.startsWith("image/")) return;
      const reader = new FileReader();
      reader.onload = () => setDraft((current) => (current.media.length < 5 ? { ...current, media: [...current.media, String(reader.result)] } : current));
      reader.readAsDataURL(file);
    });
  }

  function toggleSetting(index: number) {
    setDraft((current) => {
      const settings = [...current.settings] as Addon["settings"];
      settings[index] = !settings[index];
      return { ...current, settings };
    });
  }

  function toggleLink(index: number) {
    setDraft((current) => ({
      ...current,
      links: current.links.includes(index) ? current.links.filter((value) => value !== index) : [...current.links, index],
    }));
  }

  return (
    <div className="services-page">
      <ServicesPageHeader
        title="Services & Pricing"
        subtitle="Create, organize and manage salon services, pricing, duration and staff assignment."
        actionLabel="Add Add-on"
        onAction={() => setModalOpen(true)}
      />

      <div className="sa-workspace">
        {/* Category rail ------------------------------------------------ */}
        <nav className="sa-rail" aria-label="Add-on categories">
          {["All", ...CATS].map((name, index) => (
            <button
              key={name}
              type="button"
              className={rail === index ? "active" : ""}
              onClick={() => { setRail(index); setCategory("All Categories"); setPage(1); }}
            >
              <span aria-hidden="true">{index === 0 ? <Grid2X2 /> : index === 1 ? <Scissors /> : index === 2 ? <Sparkles /> : <span>✦</span>}</span>
              {name} Add-ons ({index === 0 ? addons.length : addons.filter((item) => item.cat === index - 1).length})
            </button>
          ))}
        </nav>

        {/* List --------------------------------------------------------- */}
        <section className="sa-list">
          <div className="sa-list-head">
            <div>
              <h2>{rail === 0 ? "Service" : CATS[rail - 1]} Add-ons ({matching.length})</h2>
              <p>Create and manage add-on services that can be offered with main services.</p>
            </div>
          </div>

          <div className="sa-toolbar">
            <label className="sa-filter">
              <Filter aria-hidden="true" />
              <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} aria-label="Category">
                <option>All Categories</option>
                {CAT_LABELS.map((label) => <option key={label}>{label}</option>)}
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

          {!gridView ? (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th className="sa-check">
                      <input type="checkbox" checked={allChecked} onChange={() => setChecked(allChecked ? new Set() : new Set(paged.map((item) => item.id)))} aria-label="Select page" />
                    </th>
                    <th>Add-on Name</th>
                    <th>Category</th>
                    <th>Price (₹)</th>
                    <th>Duration</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {paged.map((item) => (
                    <tr key={item.id} className={selectedId === item.id ? "selected" : ""} onClick={() => select(item)}>
                      <td className="sa-check" onClick={(event) => event.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked.has(item.id)}
                          onChange={() => setChecked((prev) => {
                            const next = new Set(prev);
                            if (next.has(item.id)) next.delete(item.id);
                            else next.add(item.id);
                            return next;
                          })}
                          aria-label={`Select ${item.name}`}
                        />
                      </td>
                      <td>
                        <div className="sa-person">
                          {item.media[0] ? <img src={item.media[0]} alt="" /> : <span className="sa-icon-fallback"><Sparkles aria-hidden="true" /></span>}
                          <strong>{item.name || "New Add-on"}</strong>
                        </div>
                      </td>
                      <td><span className="sa-category">{CAT_LABELS[item.cat]}</span></td>
                      <td className="sa-price">{money(item.price)}</td>
                      <td>{item.min} min</td>
                      <td><span className={`sa-status ${item.active ? "active" : "inactive"}`}>{item.active ? "Active" : "Inactive"}</span></td>
                      <td className="sa-row-actions" onClick={(event) => event.stopPropagation()}>
                        <button
                          aria-label={`More actions for ${item.name}`}
                          aria-expanded={menuFor === item.id}
                          onClick={() => setMenuFor(menuFor === item.id ? null : item.id)}
                        ><MoreVertical aria-hidden="true" /></button>
                        {menuFor === item.id && (
                          <div className="sa-row-menu" role="menu">
                            <button role="menuitem" onClick={() => { setMenuFor(null); select(item); }}><Eye aria-hidden="true" /> View details</button>
                            <button role="menuitem" onClick={() => { setMenuFor(null); duplicate(item); }}><Copy aria-hidden="true" /> Duplicate</button>
                            <button role="menuitem" onClick={() => { setMenuFor(null); remove(item); }}><Trash2 aria-hidden="true" /> Delete</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="sa-grid-view">
              {paged.map((item) => (
                <button key={item.id} type="button" className={selectedId === item.id ? "selected" : ""} onClick={() => select(item)}>
                  {item.media[0] ? <img src={item.media[0]} alt="" /> : <span className="sa-icon-fallback"><Sparkles aria-hidden="true" /></span>}
                  <strong>{item.name || "New Add-on"}</strong>
                  <small>{CAT_LABELS[item.cat]}</small>
                  <span>{money(item.price)} · {item.min} min</span>
                </button>
              ))}
            </div>
          )}
          {paged.length === 0 && <div className="sa-empty">No add-ons found.</div>}

          <footer className="sa-footer">
            <span>Showing {matching.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, matching.length)} of {matching.length} add-ons</span>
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

        {/* Detail ------------------------------------------------------- */}
        <section className="sa-detail">
          <div className="sa-detail-head">
            {draft.media[0] ? <img src={draft.media[0]} alt="" /> : <span className="sa-icon-fallback large"><Sparkles aria-hidden="true" /></span>}
            <div className="sa-detail-title">
              <div className="sa-title-row">
                <h2>{draft.name || "New Add-on"}</h2>
                <span className={`sa-status ${draft.active ? "active" : "inactive"}`}><span className="sa-dot" /> {draft.active ? "Active" : "Inactive"}</span>
              </div>
              <p>{CAT_LABELS[draft.cat]} <span aria-hidden="true">•</span> Add-on ID: {draft.code || codeFor(draft.id)}</p>
            </div>
            <div className="sa-detail-actions">
              <button type="button" className="sa-preview" onClick={() => showToast("Preview is not available in this demo.")}><Eye aria-hidden="true" /> Preview</button>
              <button type="button" className="sa-icon" title="Duplicate add-on" aria-label="Duplicate add-on" onClick={() => duplicate(draft)}><Copy aria-hidden="true" /></button>
              <button type="button" className="sa-icon danger" title="Delete add-on" aria-label="Delete add-on" onClick={() => remove(draft)}><Trash2 aria-hidden="true" /></button>
            </div>
          </div>

          <nav className="sa-tabs" aria-label="Add-on details">
            {TABS.map((label) => (
              <button key={label} type="button" className={tab === label ? "active" : ""} aria-pressed={tab === label} onClick={() => setTab(label)}>{label}</button>
            ))}
          </nav>

          <form className="sa-detail-body" onSubmit={save}>
            {tab === "Basic Details" && (
              <>
                <div className="sa-form-grid">
                  <label className="sa-field"><span>Add-on Name <em>*</em></span><input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="e.g. Hair Serum" required /></label>
                  <label className="sa-field"><span>Add-on Code</span><input value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value })} placeholder={codeFor(draft.id)} /></label>
                  <label className="sa-field sa-category-field">
                    <span>Category <em>*</em></span>
                    <span className="sa-select-wrap">
                      <Scissors aria-hidden="true" />
                      <select value={draft.cat} onChange={(event) => setDraft({ ...draft, cat: Number(event.target.value) })}>
                        {CAT_LABELS.map((label, index) => <option key={label} value={index}>{label}</option>)}
                      </select>
                    </span>
                  </label>
                  <label className="sa-field"><span>Price (₹) <em>*</em></span><input type="number" min="0" value={draft.price} onChange={(event) => setDraft({ ...draft, price: Number(event.target.value) })} /></label>
                  <div className="sa-field">
                    <span>Duration <em>*</em></span>
                    <span className="sa-duration">
                      <input type="number" min="0" value={draft.min} onChange={(event) => setDraft({ ...draft, min: Number(event.target.value) })} aria-label="Duration" />
                      <select defaultValue="Minutes" aria-label="Duration unit"><option>Minutes</option><option>Hours</option></select>
                    </span>
                  </div>
                </div>
                <label className="sa-field sa-description">
                  <span>Description</span>
                  <textarea rows={3} maxLength={250} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="Describe this add-on…" />
                  <small className="sa-counter">{draft.description.length}/250</small>
                </label>

                <div className="sa-bottom-grid">
                  <div className="sa-card">
                    <h3 className="sa-with-info">Add-on Media <Info aria-hidden="true" /></h3>
                    <div className="sa-media-list">
                      {draft.media.map((src, index) => (
                        <span className="sa-media-item" key={`${src}-${index}`}>
                          <img src={src} alt="" />
                          <button type="button" aria-label="Remove image" onClick={() => setDraft({ ...draft, media: draft.media.filter((_, i) => i !== index) })}><X aria-hidden="true" /></button>
                        </span>
                      ))}
                      {draft.media.length < 5 && (
                        <label className="sa-add-media">
                          <Plus aria-hidden="true" />
                          <span>Add Image<small>(Up to 5)</small></span>
                          <input type="file" accept="image/*" multiple onChange={onMediaChange} aria-label="Add images" />
                        </label>
                      )}
                    </div>
                  </div>
                  <div className="sa-card">
                    <h3>Add-on Settings</h3>
                    {SETTING_LABELS.map((label, index) => (
                      <label className="sa-setting" key={label}>
                        <input type="checkbox" checked={draft.settings[index]} onChange={() => toggleSetting(index)} />
                        <span>{label}</span><Info aria-hidden="true" />
                      </label>
                    ))}
                  </div>
                </div>
              </>
            )}

            {tab === "Applicable Services" && (
              <div className="sa-card">
                <h3>Applicable Services</h3>
                <p className="sa-note">Select the main services this add-on can be offered with.</p>
                <div className="sa-links">
                  {SERVICE_NAMES.map((name, index) => (
                    <label className="sa-setting" key={name}>
                      <input type="checkbox" checked={draft.links.includes(index)} onChange={() => toggleLink(index)} />
                      <span>{name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {tab === "More Settings" && (
              <div className="sa-card">
                <h3>More Settings</h3>
                <label className="sa-setting">
                  <input type="checkbox" checked={draft.active} onChange={() => setDraft({ ...draft, active: !draft.active })} />
                  <span>Active (visible to customers)</span><Info aria-hidden="true" />
                </label>
                <label className="sa-field"><span>Add-on Code</span><input value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value })} /></label>
              </div>
            )}

            <footer className="sa-detail-footer">
              <button type="button" className="sa-cancel" onClick={resetDraft} disabled={!dirty}>Cancel</button>
              <button type="submit" className="sa-save">Save Add-on</button>
            </footer>
          </form>
        </section>
      </div>

      {modalOpen && (
        <AddAddonModal
          categories={CATS}
          services={SERVICE_NAMES}
          defaultCode={codeFor(Math.max(0, ...addons.map((item) => item.id)) + 1)}
          onClose={() => setModalOpen(false)}
          onSave={saveNewAddon}
        />
      )}

      {toast && <div className="sa-toast" role="status">{toast}</div>}
    </div>
  );
}

export default ServicesAddonsPage;
