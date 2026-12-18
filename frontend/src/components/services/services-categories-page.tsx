"use client";
/* eslint-disable @next/next/no-img-element -- category thumbnails are static assets / local uploads */

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  CalendarCheck,
  Check,
  Clipboard,
  Copy,
  Crown,
  Eye,
  Layers,
  MoreHorizontal,
  Pencil,
  Scissors,
  Search,
  Settings2,
  Smartphone,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react";
import { ServicesPageHeader } from "./services-subnav";
import AddCategoryModal, { type NewCategoryValues } from "./add-category-modal";
import "../../styles/services-categories.css";

/* ------------------------------------------------------------------ */
/* Types & sample data — mirrors Services Category List.png            */
/* ------------------------------------------------------------------ */

type CategoryStatus = "Active" | "Inactive";

interface Category {
  id: number;
  name: string;
  code: string;
  description: string;
  image: string;
  services: number;
  status: CategoryStatus;
  /** Online booking, customer app, staff assignment, memberships, packages. */
  flags: [boolean, boolean, boolean, boolean, boolean];
}

interface SettingDef {
  label: string;
  icon: typeof CalendarCheck;
  key: number;
}

const STORAGE_KEY = "salondesk-service-categories-v1";

const INITIAL_CATEGORIES: Category[] = [
  { id: 1, name: "Hair Services", code: "CAT-HAIR", description: "Haircut, styling, colouring and treatment services for all hair types.", image: "/services/category-0.webp", services: 15, status: "Active", flags: [true, true, false, true, true] },
  { id: 2, name: "Skin & Beauty", code: "CAT-SKIN", description: "Facials, cleanup, skincare and beauty treatments for every skin type.", image: "/services/category-1.webp", services: 9, status: "Active", flags: [true, true, false, true, true] },
  { id: 3, name: "Spa & Wellness", code: "CAT-SPA", description: "Relaxation and wellness therapies for body and mind.", image: "/services/category-3.webp", services: 6, status: "Active", flags: [true, true, false, true, true] },
  { id: 4, name: "Nail Services", code: "CAT-NAIL", description: "Manicure, pedicure and nail care services.", image: "/services/category-5.webp", services: 5, status: "Active", flags: [true, true, false, false, true] },
  { id: 5, name: "Men's Grooming", code: "CAT-MEN", description: "Beard, shave and men's care services.", image: "/services/category-2.webp", services: 7, status: "Active", flags: [true, true, false, true, true] },
  { id: 6, name: "Makeup", code: "CAT-MAKEUP", description: "Party, bridal and professional makeup services.", image: "/services/category-4.webp", services: 4, status: "Active", flags: [true, true, true, false, false] },
  { id: 7, name: "Hair Treatments", code: "CAT-TREAT", description: "Hair spa, keratin, smoothening and more.", image: "/services/category-7.webp", services: 3, status: "Active", flags: [true, true, false, true, true] },
  { id: 8, name: "Packages", code: "CAT-PACK", description: "Combination services and special packs.", image: "/services/category-6.webp", services: 4, status: "Active", flags: [false, true, false, true, true] },
];

const TABS = ["Basic Details", "Services", "Online Booking", "Display Settings"] as const;
type DetailTab = (typeof TABS)[number];

const SETTINGS: SettingDef[] = [
  { label: "Show in Online Booking", icon: CalendarCheck, key: 0 },
  { label: "Show in Customer App", icon: Smartphone, key: 1 },
  { label: "Require Staff Assignment", icon: UserRound, key: 2 },
  { label: "Include in Memberships", icon: Crown, key: 3 },
  { label: "Allow in Packages", icon: Layers, key: 4 },
];

const SAMPLE_SERVICES: Record<number, Array<[string, string, number]>> = {
  1: [["Haircut", "30 min", 499], ["Hair Colour", "90 min", 2499], ["Beard Trim", "20 min", 299], ["Hair Wash", "30 min", 399], ["Blow Dry", "45 min", 699]],
  2: [["Facial", "60 min", 1899], ["Clean Up", "30 min", 699], ["De-Tan Facial", "45 min", 1299]],
  3: [["Head Massage", "30 min", 899], ["Aromatherapy", "60 min", 1999]],
  4: [["Manicure", "45 min", 699], ["Pedicure", "60 min", 899], ["Nail Art", "30 min", 499]],
  5: [["Classic Shave", "30 min", 499], ["Beard Styling", "20 min", 299], ["Hot Towel Shave", "45 min", 799]],
  6: [["Party Makeup", "60 min", 2499], ["Bridal Makeup", "120 min", 6999]],
  7: [["Hair Spa", "60 min", 1499], ["Keratin Treatment", "120 min", 4999]],
  8: [["Bridal Package", "180 min", 9999], ["Hair & Spa Combo", "120 min", 3999]],
};

function clone(category: Category): Category {
  return { ...category, flags: [...category.flags] as Category["flags"] };
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

function ServicesCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [selectedId, setSelectedId] = useState<number>(1);
  const [draft, setDraft] = useState<Category>(() => clone(INITIAL_CATEGORIES[0]));
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<DetailTab>("Basic Details");
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        const parsed = stored ? (JSON.parse(stored) as Category[]) : null;
        if (active && Array.isArray(parsed) && parsed.length) {
          setCategories(parsed);
          const first = parsed.find((c) => c.id === selectedId) ?? parsed[0];
          setSelectedId(first.id);
          setDraft(clone(first));
        }
      } catch { /* fall back to sample data */ }
    });
    return () => { active = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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

  function persist(next: Category[]) {
    setCategories(next);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categories.filter((c) => !q || `${c.name} ${c.code} ${c.description}`.toLowerCase().includes(q));
  }, [categories, query]);

  function select(category: Category) {
    setSelectedId(category.id);
    setDraft(clone(category));
    setTab("Basic Details");
    setMenuFor(null);
  }

  function resetDraft() {
    const current = categories.find((c) => c.id === selectedId);
    if (current) setDraft(clone(current));
  }

  function save() {
    if (!draft.name.trim()) { showToast("Category name is required."); return; }
    const entry: Category = {
      ...draft,
      name: draft.name.trim(),
      code: draft.code.trim(),
      description: draft.description.trim(),
    };
    const exists = categories.some((c) => c.id === entry.id);
    const next = exists
      ? categories.map((c) => (c.id === entry.id ? entry : c))
      : [...categories, entry];
    persist(next);
    setSelectedId(entry.id);
    setDraft(clone(entry));
    showToast("Category saved in this browser.");
  }

  function saveNewCategory(values: NewCategoryValues) {
    const id = Math.max(0, ...categories.map((c) => c.id)) + 1;
    const entry: Category = {
      id,
      name: values.name,
      code: values.code || `CAT-${String(id).padStart(3, "0")}`,
      description: values.description,
      image: values.image ?? "/services/category-0.webp",
      services: 0,
      status: "Active",
      flags: [...values.flags] as Category["flags"],
    };
    persist([...categories, entry]);
    setSelectedId(id);
    setDraft(clone(entry));
    setTab("Basic Details");
    setQuery("");
    setModalOpen(false);
    showToast("New category created.");
  }

  function duplicate(category: Category) {
    const id = Math.max(0, ...categories.map((c) => c.id)) + 1;
    const copy: Category = { ...clone(category), id, name: `${category.name} (Copy)`, code: `${category.code}-COPY` };
    persist([...categories, copy]);
    select(copy);
    showToast("Category duplicated.");
  }

  function remove(category: Category) {
    if (!window.confirm(`Delete category ${category.name || "Untitled"}?`)) return;
    const next = categories.filter((c) => c.id !== category.id);
    persist(next);
    if (selectedId === category.id && next.length) select(next[0]);
    setChecked((prev) => { const copySet = new Set(prev); copySet.delete(category.id); return copySet; });
    showToast("Category deleted.");
  }

  function onImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setDraft((current) => ({ ...current, image: String(reader.result) }));
    reader.readAsDataURL(file);
  }

  function toggleFlag(key: number) {
    setDraft((current) => {
      const flags = [...current.flags] as Category["flags"];
      flags[key] = !flags[key];
      return { ...current, flags };
    });
  }

  const allChecked = filtered.length > 0 && filtered.every((c) => checked.has(c.id));
  const selected = categories.find((c) => c.id === selectedId) ?? null;
  const dirty = selected ? JSON.stringify(selected) !== JSON.stringify(draft) : false;

  return (
    <div className="services-page">
      {/* Shared page head + common inner menu */}
      <ServicesPageHeader
        title="Service Categories"
        subtitle="Organize your services into categories for easy management, pricing and online booking."
        actionLabel="Add Category"
        onAction={() => setModalOpen(true)}
      />

      <div className="services-categories-workspace">
        {/* Category list ------------------------------------------------ */}
        <section className="sc-list-panel">
          <div className="sc-list-head">
            <h2>All Categories ({categories.length})</h2>
            <label className="sc-search">
              <Search aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search categories..."
                aria-label="Search categories"
              />
            </label>
          </div>

          <div className="sc-table-wrap">
            <table className="sc-table">
              <thead>
                <tr>
                  <th className="sc-check">
                    <input
                      type="checkbox"
                      checked={allChecked}
                      onChange={() => setChecked(allChecked ? new Set() : new Set(filtered.map((c) => c.id)))}
                      aria-label="Select all categories"
                    />
                  </th>
                  <th>Category Name</th>
                  <th>Services</th>
                  <th>Status</th>
                  <th className="sc-actions-head">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((category) => (
                  <tr
                    key={category.id}
                    className={selectedId === category.id ? "selected" : ""}
                    onClick={() => select(category)}
                  >
                    <td className="sc-check" onClick={(event) => event.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={checked.has(category.id)}
                        onChange={() => setChecked((prev) => {
                          const next = new Set(prev);
                          if (next.has(category.id)) next.delete(category.id);
                          else next.add(category.id);
                          return next;
                        })}
                        aria-label={`Select ${category.name}`}
                      />
                    </td>
                    <td>
                      <div className="sc-person">
                        <img src={category.image} alt="" />
                        <div>
                          <strong>{category.name || "Untitled category"}</strong>
                          <small>{category.description}</small>
                        </div>
                      </div>
                    </td>
                    <td className="sc-count">{category.services}</td>
                    <td>
                      <span className={`sc-status ${category.status.toLowerCase()}`}>
                        <Check aria-hidden="true" /> {category.status}
                      </span>
                    </td>
                    <td className="sc-actions" onClick={(event) => event.stopPropagation()}>
                      <button aria-label={`Edit ${category.name}`} onClick={() => select(category)}><Pencil aria-hidden="true" /></button>
                      <div className="sc-menu-wrap">
                        <button
                          aria-label={`More actions for ${category.name}`}
                          aria-expanded={menuFor === category.id}
                          onClick={() => setMenuFor(menuFor === category.id ? null : category.id)}
                        >
                          <MoreHorizontal aria-hidden="true" />
                        </button>
                        {menuFor === category.id && (
                          <div className="sc-row-menu" role="menu">
                            <button role="menuitem" onClick={() => { setMenuFor(null); select(category); }}>
                              <Eye aria-hidden="true" /> Preview
                            </button>
                            <button role="menuitem" onClick={() => { setMenuFor(null); duplicate(category); }}>
                              <Copy aria-hidden="true" /> Duplicate
                            </button>
                            <button role="menuitem" onClick={() => { setMenuFor(null); remove(category); }}>
                              <Trash2 aria-hidden="true" /> Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length === 0 && <div className="sc-empty">No categories found.</div>}
          </div>

          <div className="sc-footer">Showing 1 – {filtered.length} of {filtered.length} categories</div>
        </section>

        {/* Category detail --------------------------------------------- */}
        <section className="sc-detail-panel">
          {draft ? (
            <>
              <div className="sc-detail-head">
                <img src={draft.image} alt="" />
                <div className="sc-detail-title">
                  <div className="sc-title-row">
                    <h2>{draft.name || "New Category"}</h2>
                    <span className={`sc-status ${draft.status.toLowerCase()}`}>
                      <Check aria-hidden="true" /> {draft.status}
                    </span>
                  </div>
                  <p>{draft.description || "Add a description for this category."}</p>
                </div>
                <div className="sc-detail-actions">
                  <button type="button" className="sc-preview" onClick={() => showToast("Preview is not available in this demo.")}>
                    <Eye aria-hidden="true" /> Preview
                  </button>
                  <button type="button" className="sc-icon-btn" title="Duplicate category" aria-label="Duplicate category" onClick={() => duplicate(draft)}>
                    <Copy aria-hidden="true" />
                  </button>
                  <button type="button" className="sc-icon-btn danger" title="Delete category" aria-label="Delete category" onClick={() => remove(draft)}>
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              </div>

              <nav className="sc-tabs" aria-label="Category details">
                {TABS.map((label) => (
                  <button
                    key={label}
                    type="button"
                    className={tab === label ? "active" : ""}
                    aria-pressed={tab === label}
                    onClick={() => setTab(label)}
                  >
                    {label}{label === "Services" ? ` (${selected?.services ?? 0})` : ""}
                  </button>
                ))}
              </nav>

              <div className="sc-detail-body">
                {tab === "Basic Details" && (
                  <>
                    <div className="sc-form-grid">
                      <label className="sc-field">
                        <span>Category Name <em>*</em></span>
                        <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="e.g. Hair Services" required />
                      </label>
                      <label className="sc-field">
                        <span>Category Code (Optional)</span>
                        <input value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value })} placeholder="CAT-HAIR" />
                      </label>
                    </div>

                    <div className="sc-basic-row">
                      <div className="sc-description">
                        <label className="sc-field">
                          <span>Description</span>
                          <textarea
                            rows={3}
                            maxLength={250}
                            value={draft.description}
                            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                            placeholder="What does this category include?"
                          />
                        </label>
                        <span className="sc-counter">{draft.description.length}/250</span>
                      </div>
                      <label className="sc-image-field">
                        <span>Icon / Image</span>
                        <span className="sc-image-box">
                          <img src={draft.image} alt="Category icon" />
                          <span className="sc-image-edit" aria-hidden="true"><Pencil /></span>
                          <input type="file" accept="image/jpeg,image/png" onChange={onImageChange} aria-label="Upload category image" />
                        </span>
                        <small>JPG, PNG (Max 2 MB)</small>
                      </label>
                    </div>

                    <div className="sc-settings">
                      <h3><Settings2 aria-hidden="true" /> Category Settings</h3>
                      {SETTINGS.map(({ label, icon: Icon, key }) => (
                        <div className="sc-setting-row" key={label}>
                          <span className="sc-setting-icon"><Icon aria-hidden="true" /></span>
                          <strong>{label}</strong>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={draft.flags[key]}
                            aria-label={label}
                            className={`sc-switch ${draft.flags[key] ? "on" : ""}`}
                            onClick={() => toggleFlag(key)}
                          >
                            <span />
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {tab === "Services" && (
                  <div className="sc-services-tab">
                    <h3>Services in {draft.name || "this category"}</h3>
                    {(SAMPLE_SERVICES[selected?.id ?? 0] ?? []).map(([name, duration, price]) => (
                      <div className="sc-service-row" key={name}>
                        <span className="sc-service-icon"><Scissors aria-hidden="true" /></span>
                        <strong>{name}</strong>
                        <span>{duration}</span>
                        <b>₹{price.toLocaleString("en-IN")}</b>
                      </div>
                    ))}
                    {(SAMPLE_SERVICES[selected?.id ?? 0] ?? []).length === 0 && (
                      <div className="sc-empty">No services in this category yet.</div>
                    )}
                  </div>
                )}

                {tab === "Online Booking" && (
                  <div className="sc-settings">
                    <h3><CalendarCheck aria-hidden="true" /> Online Booking</h3>
                    {SETTINGS.slice(0, 2).map(({ label, icon: Icon, key }) => (
                      <div className="sc-setting-row" key={label}>
                        <span className="sc-setting-icon"><Icon aria-hidden="true" /></span>
                        <strong>{label}</strong>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={draft.flags[key]}
                          aria-label={label}
                          className={`sc-switch ${draft.flags[key] ? "on" : ""}`}
                          onClick={() => toggleFlag(key)}
                        >
                          <span />
                        </button>
                      </div>
                    ))}
                    <p className="sc-note">These controls are shared with Basic Details so the settings stay in sync.</p>
                  </div>
                )}

                {tab === "Display Settings" && (
                  <div className="sc-settings">
                    <h3><Sparkles aria-hidden="true" /> Display Settings</h3>
                    <label className="sc-field">
                      <span>Category ID</span>
                      <input value={`CAT-${String(draft.id).padStart(3, "0")}`} readOnly />
                    </label>
                    <label className="sc-field">
                      <span>Category status</span>
                      <select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as CategoryStatus })}>
                        <option>Active</option>
                        <option>Inactive</option>
                      </select>
                    </label>
                    <p className="sc-note">Use display order to arrange categories in booking forms and menus.</p>
                  </div>
                )}
              </div>

              <footer className="sc-detail-footer">
                <button type="button" className="sc-cancel" onClick={resetDraft} disabled={!dirty}>Cancel</button>
                <button type="button" className="sc-save" onClick={save}>
                  <Clipboard aria-hidden="true" /> Save Category
                </button>
              </footer>
            </>
          ) : (
            <div className="sc-empty">Select a category to view its details.</div>
          )}
        </section>
      </div>

      {modalOpen && (
        <AddCategoryModal
          existing={categories.map((category) => ({ name: category.name, code: category.code }))}
          defaultCode={`CAT-${String(Math.max(0, ...categories.map((c) => c.id)) + 1).padStart(3, "0")}`}
          onClose={() => setModalOpen(false)}
          onSave={saveNewCategory}
        />
      )}

      {toast && <div className="sc-toast" role="status">{toast}</div>}
    </div>
  );
}

export default ServicesCategoriesPage;
