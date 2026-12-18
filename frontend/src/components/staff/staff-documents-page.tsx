"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  BadgeCheck,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  Grid2X2,
  IdCard,
  Landmark,
  List,
  MoreHorizontal,
  Plus,
  Scale,
  ScrollText,
  Search,
  ShieldCheck,
  Upload,
  Users,
  type LucideIcon,
} from "lucide-react";
import { StaffPageHeader } from "./staff-subnav";
import "../../styles/staff-documents.css";

interface DocumentRecord {
  id: number;
  name: string;
  type: "pdf" | "doc" | "xls";
  category: string;
  person: string;
  uploaded: string;
  expiry: string;
  status: "Active" | "Expiring Soon" | "Expired";
  folder: number;
}

const DOC_KEY = "salondesk.documents.v1";

const FOLDERS: Array<{ label: string; count: number; icon: LucideIcon }> = [
  { label: "All Documents", count: 248, icon: FolderOpen },
  { label: "Staff Documents", count: 86, icon: Users },
  { label: "ID Proofs", count: 36, icon: IdCard },
  { label: "Contracts & Agreements", count: 28, icon: ScrollText },
  { label: "Certificates & Training", count: 34, icon: BadgeCheck },
  { label: "Policies", count: 18, icon: ShieldCheck },
  { label: "Licenses & Registrations", count: 12, icon: Landmark },
  { label: "Compliance", count: 16, icon: Scale },
  { label: "Others", count: 18, icon: Folder },
];

const CATEGORIES = ["Contracts", "Policies", "ID Proofs", "Compensation", "Compliance", "Certificates", "Licenses", "Registrations"];
const PEOPLE = ["All Staff", "Aman Verma", "Neha Sharma", "Raj Mehta", "Pooja Singh", "Business"];
const SORTS = ["Last Modified", "Name A–Z", "Name Z–A", "Expiry Date", "Upload Date"];
const ROWS_OPTIONS = [8, 16, 32];

const SAMPLE: Array<[string, DocumentRecord["type"], string, string, string, string, DocumentRecord["status"]]> = [
  ["Employment Contract – Aman Verma.pdf", "pdf", "Contracts", "Aman Verma", "10 Dec 2026", "09 Dec 2028", "Active"],
  ["Salon Policy & Code of Conduct.docx", "doc", "Policies", "All Staff", "08 Dec 2026", "—", "Active"],
  ["Neha Sharma – ID Proof (Aadhaar).pdf", "pdf", "ID Proofs", "Neha Sharma", "06 Dec 2026", "—", "Active"],
  ["Commission Structure – Dec 2026.xlsx", "xls", "Compensation", "All Staff", "05 Dec 2026", "—", "Active"],
  ["Hygiene & Safety Compliance.pdf", "pdf", "Compliance", "Business", "01 Dec 2026", "31 Dec 2026", "Expiring Soon"],
  ["Spa Therapist Certification.pdf", "pdf", "Certificates", "Pooja Singh", "28 Nov 2026", "28 Nov 2028", "Active"],
  ["GST Registration Certificate.docx", "doc", "Licenses", "Business", "20 Nov 2026", "19 Nov 2031", "Active"],
  ["Shop & Establishment License.pdf", "pdf", "Registrations", "Business", "18 Nov 2026", "17 Nov 2028", "Active"],
];

function buildDocuments(): DocumentRecord[] {
  const folderFor: Record<string, number> = {
    Contracts: 3, Policies: 5, "ID Proofs": 2, Compensation: 1,
    Compliance: 7, Certificates: 4, Licenses: 6, Registrations: 6,
  };
  return Array.from({ length: 248 }, (_, index) => {
    if (index < SAMPLE.length) {
      const [name, type, category, person, uploaded, expiry, status] = SAMPLE[index];
      return { id: index + 1, name, type, category, person, uploaded, expiry, status, folder: folderFor[category] ?? 8 };
    }
    const category = CATEGORIES[index % CATEGORIES.length];
    const status: DocumentRecord["status"] = index < 233 ? "Active" : index < 244 ? "Expiring Soon" : "Expired";
    const day = 1 + (index % 28);
    const month = 1 + (index % 12);
    return {
      id: index + 1,
      name: `${category} Record ${index - 7}.${index % 3 === 0 ? "xlsx" : index % 3 === 1 ? "docx" : "pdf"}`,
      type: index % 3 === 0 ? "xls" : index % 3 === 1 ? "doc" : "pdf",
      category,
      person: PEOPLE[index % PEOPLE.length],
      uploaded: `${String(day).padStart(2, "0")} ${new Date(2026, month - 1, 1).toLocaleDateString("en-GB", { month: "short" })} 2026`,
      expiry: status === "Active" ? "—" : `${String(day).padStart(2, "0")} ${new Date(2027, month - 1, 1).toLocaleDateString("en-GB", { month: "short" })} 2027`,
      status,
      folder: folderFor[category] ?? 8,
    };
  });
}

function StaffDocumentsPage() {
  const [documents, setDocuments] = useState<DocumentRecord[]>(buildDocuments);
  const [folder, setFolder] = useState(0);
  const [category, setCategory] = useState("All Categories");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("Last Modified");
  const [grid, setGrid] = useState(false);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [dialog, setDialog] = useState<"upload" | "folder" | null>(null);
  const [preview, setPreview] = useState<DocumentRecord | null>(null);
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState(CATEGORIES[0]);
  const [newPerson, setNewPerson] = useState(PEOPLE[0]);
  const [newExpiry, setNewExpiry] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem(DOC_KEY);
        const parsed = stored ? (JSON.parse(stored) as DocumentRecord[]) : null;
        if (active && Array.isArray(parsed) && parsed.length) setDocuments(parsed);
      } catch { /* fall back to sample data */ }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  function persist(next: DocumentRecord[]) {
    setDocuments(next);
    try { window.localStorage.setItem(DOC_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = documents.filter((doc) =>
      (folder === 0 || doc.folder === folder) &&
      (category === "All Categories" || doc.category === category) &&
      (!q || `${doc.name} ${doc.person} ${doc.category}`.toLowerCase().includes(q))
    );
    if (sort === "Name A–Z") return [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "Name Z–A") return [...list].sort((a, b) => b.name.localeCompare(a.name));
    if (sort === "Expiry Date") return [...list].sort((a, b) => a.expiry.localeCompare(b.expiry));
    return list;
  }, [documents, folder, category, query, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const allChecked = paged.length > 0 && paged.every((doc) => checked.has(doc.id));

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newName.trim()) { showToast("Enter a document name."); return; }
    const id = Math.max(0, ...documents.map((doc) => doc.id)) + 1;
    const entry: DocumentRecord = {
      id,
      name: newName.trim(),
      type: "pdf",
      category: newCategory,
      person: newPerson,
      uploaded: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
      expiry: newExpiry || "—",
      status: "Active",
      folder: FOLDERS.findIndex((item) => item.label === newCategory) || 1,
    };
    persist([entry, ...documents]);
    setDialog(null);
    setNewName("");
    setNewExpiry("");
    setFolder(0);
    setPage(1);
    showToast("Document uploaded.");
  }

  function remove(doc: DocumentRecord) {
    if (!window.confirm(`Delete ${doc.name}?`)) return;
    persist(documents.filter((item) => item.id !== doc.id));
    setPreview(null);
    setMenuFor(null);
    showToast("Document deleted.");
  }

  function download(doc: DocumentRecord) {
    const text = `${doc.name}\n${doc.category}\n${doc.person}\nUploaded: ${doc.uploaded}\nExpiry: ${doc.expiry}\nStatus: ${doc.status}\n`;
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${doc.name}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Document details downloaded.");
  }

  const metrics = [
    { label: "Total Documents", value: documents.length, icon: FileText, tone: "violet" },
    { label: "Active Documents", value: documents.filter((doc) => doc.status === "Active").length, icon: ShieldCheck, tone: "green" },
    { label: "Expiring Soon", value: documents.filter((doc) => doc.status === "Expiring Soon").length, icon: CalendarDays, tone: "amber" },
    { label: "Expired", value: documents.filter((doc) => doc.status === "Expired").length, icon: MoreHorizontal, tone: "red" },
  ];

  return (
    <div className="staff-page">
      <StaffPageHeader
        actions={[
          { label: "Upload Document", icon: Upload, primary: true, onClick: () => setDialog("upload") },
        ]}
      />

      <div className="sd-head">
        <div><h2>Documents</h2><p>Store, organize and manage staff and business documents securely.</p></div>
        <div className="sd-tools">
          <label className="sd-search"><Search aria-hidden="true" /><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search documents..." aria-label="Search documents" /></label>
          <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} aria-label="Category"><option>All Categories</option>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select>
          <div className="sd-view-toggle">
            <button type="button" className={!grid ? "active" : ""} aria-label="List view" onClick={() => setGrid(false)}><List aria-hidden="true" /></button>
            <button type="button" className={grid ? "active" : ""} aria-label="Grid view" onClick={() => setGrid(true)}><Grid2X2 aria-hidden="true" /></button>
          </div>
        </div>
      </div>

      <div className="sd-metrics">
        {metrics.map(({ label, value, icon: Icon, tone }) => (
          <div className={`sd-metric ${tone}`} key={label}>
            <span className="sd-metric-icon"><Icon aria-hidden="true" /></span>
            <span className="sd-metric-label">{label}<strong>{value}</strong></span>
          </div>
        ))}
      </div>

      <div className="sd-layout">
        <section className="sd-card sd-folders">
          <header className="sd-card-head"><h2>Folders</h2><button type="button" className="sd-link" onClick={() => setDialog("folder")}><Plus aria-hidden="true" /> New Folder</button></header>
          <div className="sd-folder-list">
            {FOLDERS.map(({ label, count, icon: Icon }, index) => (
              <button key={label} type="button" className={folder === index ? "active" : ""} onClick={() => { setFolder(index); setPage(1); }}>
                <Icon aria-hidden="true" /><span>{label}</span><b>{index === 0 ? documents.length : count}</b>
              </button>
            ))}
          </div>
        </section>

        <section className="sd-card">
          <header className="sd-card-head">
            <h2>{folder === 0 ? "All Documents" : FOLDERS[folder].label} ({filtered.length})</h2>
            <label className="sd-sort">Sort by:
              <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort by">{SORTS.map((option) => <option key={option}>{option}</option>)}</select>
            </label>
          </header>

          {!grid ? (
            <div className="sd-table-wrap">
              <table className="sd-table">
                <thead><tr>
                  <th className="sd-check"><input type="checkbox" aria-label="Select page" checked={allChecked} onChange={(event) => setChecked(event.target.checked ? new Set(paged.map((doc) => doc.id)) : new Set())} /></th>
                  <th>Document Name</th><th>Category</th><th>Staff / Related To</th><th>Upload Date</th><th>Expiry Date</th><th>Status</th><th>Actions</th>
                </tr></thead>
                <tbody>
                  {paged.map((doc) => (
                    <tr key={doc.id}>
                      <td className="sd-check"><input type="checkbox" checked={checked.has(doc.id)} aria-label={`Select ${doc.name}`} onChange={() => setChecked((prev) => { const next = new Set(prev); if (next.has(doc.id)) next.delete(doc.id); else next.add(doc.id); return next; })} /></td>
                      <td><span className="sd-doc-name"><span className={`sd-file ${doc.type}`}><FileText aria-hidden="true" /><b>{doc.type}</b></span><strong>{doc.name}</strong></span></td>
                      <td><span className={`sd-category c${CATEGORIES.indexOf(doc.category) % 8}`}>{doc.category}</span></td>
                      <td>{doc.person}</td>
                      <td>{doc.uploaded}</td>
                      <td>{doc.expiry}</td>
                      <td><span className={`sd-status ${doc.status === "Active" ? "active" : doc.status === "Expiring Soon" ? "soon" : "expired"}`}>{doc.status === "Active" && <Check aria-hidden="true" />}{doc.status}</span></td>
                      <td>
                        <div className="sd-actions">
                          <button aria-label={`View ${doc.name}`} onClick={() => setPreview(doc)}><Eye aria-hidden="true" /></button>
                          <button aria-label={`Download ${doc.name}`} onClick={() => download(doc)}><Download aria-hidden="true" /></button>
                          <button aria-label="More" onClick={() => setMenuFor(menuFor === doc.id ? null : doc.id)}><MoreHorizontal aria-hidden="true" /></button>
                          {menuFor === doc.id && (
                            <div className="sd-row-menu" role="menu">
                              <button role="menuitem" onClick={() => { setMenuFor(null); setPreview(doc); }}>Details</button>
                              <button role="menuitem" onClick={() => { setMenuFor(null); download(doc); }}>Download</button>
                              <button role="menuitem" className="danger" onClick={() => { setMenuFor(null); remove(doc); }}>Delete</button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="sd-grid-view">
              {paged.map((doc) => (
                <button type="button" key={doc.id} className="sd-grid-card" onClick={() => setPreview(doc)}>
                  <span className={`sd-file large ${doc.type}`}><FileSpreadsheet aria-hidden="true" /></span>
                  <strong>{doc.name}</strong><small>{doc.category}</small><span>{doc.person}</span>
                </button>
              ))}
            </div>
          )}

          <footer className="sd-footer">
            <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} documents</span>
            <div className="sd-pager">
              <button type="button" aria-label="Previous" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
              {Array.from({ length: totalPages }, (_, index) => index + 1).slice(0, 5).map((number) => <button key={number} type="button" className={number === currentPage ? "active" : ""} onClick={() => setPage(number)}>{number}</button>)}
              <button type="button" aria-label="Next" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
            </div>
            <label>Rows per page: <select value={rowsPerPage} onChange={(event) => { setRowsPerPage(Number(event.target.value)); setPage(1); }}>{ROWS_OPTIONS.map((n) => <option key={n}>{n}</option>)}</select></label>
          </footer>
        </section>
      </div>

      {dialog === "upload" && (
        <div className="sd-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <form className="sd-dialog" role="dialog" aria-modal="true" aria-labelledby="sd-upload-title" onSubmit={upload}>
            <header className="sd-dialog-head"><h2 id="sd-upload-title">Upload Document</h2><button type="button" aria-label="Close" onClick={() => setDialog(null)}>×</button></header>
            <div className="sd-dialog-body">
              <label><span>Document name</span><input value={newName} onChange={(event) => setNewName(event.target.value)} required placeholder="e.g. Employment Contract" /></label>
              <label><span>Category</span><select value={newCategory} onChange={(event) => setNewCategory(event.target.value)}>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label><span>Staff / Related To</span><select value={newPerson} onChange={(event) => setNewPerson(event.target.value)}>{PEOPLE.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label><span>Expiry date (optional)</span><input type="date" value={newExpiry} onChange={(event) => setNewExpiry(event.target.value)} /></label>
            </div>
            <footer className="sd-dialog-foot"><button type="button" onClick={() => setDialog(null)}>Cancel</button><button type="submit" className="primary-save">Upload</button></footer>
          </form>
        </div>
      )}
      {dialog === "folder" && (
        <div className="sd-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <form className="sd-dialog" role="dialog" aria-modal="true" aria-labelledby="sd-folder-title" onSubmit={(event) => { event.preventDefault(); setDialog(null); showToast("New folder created."); }}>
            <header className="sd-dialog-head"><h2 id="sd-folder-title">New Folder</h2><button type="button" aria-label="Close" onClick={() => setDialog(null)}>×</button></header>
            <div className="sd-dialog-body"><label><span>Folder name</span><input required placeholder="e.g. Insurance" /></label></div>
            <footer className="sd-dialog-foot"><button type="button" onClick={() => setDialog(null)}>Cancel</button><button type="submit" className="primary-save">Create Folder</button></footer>
          </form>
        </div>
      )}
      {preview && (
        <div className="sd-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreview(null); }}>
          <div className="sd-dialog" role="dialog" aria-modal="true" aria-labelledby="sd-preview-title">
            <header className="sd-dialog-head"><h2 id="sd-preview-title">Document Details</h2><button type="button" aria-label="Close" onClick={() => setPreview(null)}>×</button></header>
            <div className="sd-dialog-body sd-preview-body">
              <span className={`sd-file large ${preview.type}`}><FileText aria-hidden="true" /></span>
              <strong>{preview.name}</strong>
              <p>{preview.category} · {preview.person}</p>
              <p>Uploaded {preview.uploaded} · Expiry {preview.expiry}</p>
              <span className={`sd-status ${preview.status === "Active" ? "active" : preview.status === "Expiring Soon" ? "soon" : "expired"}`}>{preview.status}</span>
              <p className="sd-note">Only document details are available in this demo.</p>
            </div>
            <footer className="sd-dialog-foot">
              <button type="button" onClick={() => remove(preview)} className="danger-btn">Delete</button>
              <button type="button" onClick={() => download(preview)} className="primary-save">Download Details</button>
            </footer>
          </div>
        </div>
      )}

      {toast && <div className="sd-toast" role="status">{toast}</div>}
    </div>
  );
}

export default StaffDocumentsPage;
