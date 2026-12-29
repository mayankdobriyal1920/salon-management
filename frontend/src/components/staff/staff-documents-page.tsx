"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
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
  Plus,
  Scale,
  ScrollText,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { StaffPageHeader } from "./staff-subnav";
import { apiFetch } from "@/lib/auth-client";
import type { ApiStaff } from "@/lib/staff";
import { useConfirmStore } from "@/store/confirmStore";
import "../../styles/staff-documents.css";

interface DocumentRecord {
  id: string;
  folderId: string | null;
  staffId: string | null;
  name: string;
  category: string;
  person: string;
  fileType: "pdf" | "doc" | "xls" | "txt" | "img";
  fileUrl: string;
  mimeType: string;
  sizeBytes: number;
  expiryDate: string | null;
  uploaded: string;
  status: "Active" | "Expiring Soon" | "Expired";
}

interface FolderRecord {
  id: string;
  name: string;
  createdAt: string;
}

interface DocumentsState {
  documents: DocumentRecord[];
  folders: FolderRecord[];
}

const CATEGORIES = ["Contracts", "Policies", "ID Proofs", "Compensation", "Compliance", "Certificates", "Licenses", "Registrations"];
const SORTS = ["Last Modified", "Name A–Z", "Name Z–A", "Expiry Date", "Upload Date"];
const ROWS_OPTIONS = [8, 16, 32];
const FOLDER_ICONS: LucideIcon[] = [FolderOpen, Users, IdCard, ScrollText, BadgeCheck, ShieldCheck, Landmark, Scale, Folder];

function displayDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatSize(bytes: number): string {
  if (!bytes) return "—";
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StaffDocumentsPage() {
  const [state, setState] = useState<DocumentsState>({ documents: [], folders: [] });
  const [staff, setStaff] = useState<ApiStaff[]>([]);
  const [loading, setLoading] = useState(true);
  // folderId: null = All Documents; "staff" = Staff Documents; a folder id = that folder.
  const [folderId, setFolderId] = useState<string | null>(null);
  const [category, setCategory] = useState("All Categories");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("Last Modified");
  const [grid, setGrid] = useState(false);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [dialog, setDialog] = useState<"upload" | "folder" | null>(null);
  const [preview, setPreview] = useState<DocumentRecord | null>(null);
  const [uploading, setUploading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState(CATEGORIES[0]);
  const [newPerson, setNewPerson] = useState("Business");
  const [newFolderId, setNewFolderId] = useState("");
  const [newExpiry, setNewExpiry] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmDialog = useConfirmStore((store) => store.confirm);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  // Named functions + direct calls (inline `void (async …)()` gets dropped by
  // the bundler from client bundles).
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [docRes, staffRes] = await Promise.all([
          apiFetch<DocumentsState>("/api/v1/documents"),
          apiFetch<{ staff: ApiStaff[] }>("/api/v1/staff"),
        ]);
        if (active) {
          setState(docRes);
          setStaff(staffRes.staff);
        }
      } catch (err) {
        if (active) showToast(err instanceof Error ? err.message : "Could not load documents.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const folderList = useMemo(() => [
    { id: null as string | null, label: "All Documents", icon: FolderOpen },
    { id: "staff" as string | null, label: "Staff Documents", icon: Users },
    ...state.folders.map((folder) => ({
      id: folder.id as string | null,
      label: folder.name.replace(/s$/, ""),
      icon: FOLDER_ICONS[(state.folders.indexOf(folder) + 2) % FOLDER_ICONS.length],
    })),
  ], [state.folders]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = state.documents.filter((doc) => {
      const inFolder =
        folderId === null
          ? true
          : folderId === "staff"
            ? Boolean(doc.staffId)
            : doc.folderId === folderId;
      return inFolder &&
        (category === "All Categories" || doc.category === category) &&
        (!q || `${doc.name} ${doc.person} ${doc.category}`.toLowerCase().includes(q));
    });
    const sorted = [...list];
    if (sort === "Name A–Z") sorted.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "Name Z–A") sorted.sort((a, b) => b.name.localeCompare(a.name));
    if (sort === "Expiry Date") sorted.sort((a, b) => (a.expiryDate ?? "9999").localeCompare(b.expiryDate ?? "9999"));
    if (sort === "Upload Date") sorted.sort((a, b) => a.uploaded.localeCompare(b.uploaded));
    return sorted;
  }, [state.documents, folderId, category, query, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setFile(selected);
    if (selected && !newName.trim()) setNewName(selected.name.replace(/\.[^.]+$/, ""));
  }

  function openUpload() {
    setFile(null);
    setNewName("");
    setNewCategory(CATEGORIES[0]);
    setNewPerson("Business");
    setNewFolderId("");
    setNewExpiry("");
    setDialog("upload");
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploading) return;
    if (!file) { showToast("Choose a file to upload."); return; }
    if (!newName.trim()) { showToast("Enter a document name."); return; }
    setUploading(true);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("name", newName.trim());
      form.set("category", newCategory);
      form.set("person", newPerson);
      form.set("expiryDate", newExpiry);
      if (newFolderId) form.set("folderId", newFolderId);
      const selectedStaff = staff.find((member) => member.name === newPerson);
      if (selectedStaff) form.set("staffId", selectedStaff.id);
      const result = await apiFetch<DocumentsState>("/api/v1/documents", { method: "POST", body: form });
      setState(result);
      setDialog(null);
      setFolderId(null);
      setPage(1);
      showToast(`${newName.trim()} uploaded to R2.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not upload the document.");
    } finally {
      setUploading(false);
    }
  }

  async function addFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newFolderName.trim()) return;
    try {
      const result = await apiFetch<DocumentsState>("/api/v1/documents/folders", {
        method: "POST",
        body: JSON.stringify({ name: newFolderName.trim() }),
      });
      setState(result);
      setNewFolderName("");
      setDialog(null);
      showToast("Folder created.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not create the folder.");
    }
  }

  async function remove(doc: DocumentRecord) {
    const confirmed = await confirmDialog({
      title: "Delete document?",
      message: `${doc.name} will be permanently deleted from R2 and your document list.`,
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      const result = await apiFetch<DocumentsState>(`/api/v1/documents/${doc.id}`, { method: "DELETE" });
      setState(result);
      setPreview(null);
      showToast(`${doc.name} deleted.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete the document.");
    }
  }

  function download(doc: DocumentRecord) {
    const link = document.createElement("a");
    link.href = doc.fileUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.download = doc.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  const metrics = [
    { label: "Total Documents", value: state.documents.length, icon: FileText, tone: "violet" },
    { label: "Active Documents", value: state.documents.filter((doc) => doc.status === "Active").length, icon: ShieldCheck, tone: "green" },
    { label: "Expiring Soon", value: state.documents.filter((doc) => doc.status === "Expiring Soon").length, icon: CalendarDays, tone: "amber" },
    { label: "Expired", value: state.documents.filter((doc) => doc.status === "Expired").length, icon: X, tone: "red" },
  ];

  return (
    <div className="staff-page">
      <StaffPageHeader
        actions={[{ label: "Upload Document", icon: Upload, primary: true, onClick: openUpload }]}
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
            {folderList.map(({ id, label, icon: Icon }) => {
              const count = id === null
                ? state.documents.length
                : id === "staff"
                  ? state.documents.filter((doc) => doc.staffId).length
                  : state.documents.filter((doc) => doc.folderId === id).length;
              return (
                <button key={label} type="button" className={folderId === id ? "active" : ""} onClick={() => { setFolderId(id); setPage(1); }}>
                  <Icon aria-hidden="true" /><span>{label}</span><b>{count}</b>
                </button>
              );
            })}
          </div>
        </section>

        <section className="sd-card">
          <header className="sd-card-head">
            <h2>{folderList.find((item) => item.id === folderId)?.label ?? "All Documents"} ({filtered.length})</h2>
            <label className="sd-sort">Sort by:
              <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort by">{SORTS.map((option) => <option key={option}>{option}</option>)}</select>
            </label>
          </header>

          {!grid ? (
            <div className="sd-table-wrap">
              <table className="sd-table">
                <thead><tr>
                  <th>Document Name</th><th>Category</th><th>Staff / Related To</th><th>Upload Date</th><th>Expiry Date</th><th>Status</th><th>Actions</th>
                </tr></thead>
                <tbody>
                  {paged.map((doc) => (
                    <tr key={doc.id}>
                      <td><span className="sd-doc-name">
                        <span className={`sd-file ${doc.fileType}`}><FileText aria-hidden="true" /><b>{doc.fileType}</b></span>
                        <strong>{doc.name}</strong>
                      </span></td>
                      <td><span className={`sd-category c${CATEGORIES.indexOf(doc.category) % 8}`}>{doc.category}</span></td>
                      <td>{doc.person}</td>
                      <td>{displayDate(doc.uploaded)}</td>
                      <td>{displayDate(doc.expiryDate)}</td>
                      <td><span className={`sd-status ${doc.status === "Active" ? "active" : doc.status === "Expiring Soon" ? "soon" : "expired"}`}>{doc.status === "Active" && <Check aria-hidden="true" />}{doc.status}</span></td>
                      <td><div className="sd-actions">
                        <button aria-label={`View ${doc.name}`} onClick={() => setPreview(doc)}><Eye aria-hidden="true" /></button>
                        <button aria-label={`Download ${doc.name}`} onClick={() => download(doc)}><Download aria-hidden="true" /></button>
                        <button aria-label={`Delete ${doc.name}`} onClick={() => remove(doc)}><Trash2 aria-hidden="true" /></button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="sd-grid-view">
              {paged.map((doc) => (
                <button type="button" key={doc.id} className="sd-grid-card" onClick={() => setPreview(doc)}>
                  <span className={`sd-file large ${doc.fileType}`}><FileSpreadsheet aria-hidden="true" /></span>
                  <strong>{doc.name}</strong><small>{doc.category}</small><span>{doc.person}</span>
                </button>
              ))}
            </div>
          )}
          {paged.length === 0 && (loading ? <SkeletonLoader variant="list" label="Loading documents" rows={4} /> : <p className="sd-empty">No documents found.</p>)}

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
            <header className="sd-dialog-head"><h2 id="sd-upload-title">Upload Document</h2><button type="button" aria-label="Close" onClick={() => setDialog(null)}><X aria-hidden="true" /></button></header>
            <div className="sd-dialog-body">
              <label className="sd-file-field">
                <span>File (PDF, Word, Excel, text or image · up to 10 MB)</span>
                <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,image/jpeg,image/png,image/webp" onChange={onFileChange} required />
                {file && <small className="sd-note">{file.name} · {formatSize(file.size)}</small>}
              </label>
              <label><span>Document name</span><input value={newName} onChange={(event) => setNewName(event.target.value)} required placeholder="e.g. Employment Contract" /></label>
              <label><span>Category</span><select value={newCategory} onChange={(event) => setNewCategory(event.target.value)}>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label><span>Staff / Related To</span><select value={newPerson} onChange={(event) => setNewPerson(event.target.value)}>
                <option value="Business">Business</option>
                {staff.map((member) => <option key={member.id} value={member.name}>{member.name}</option>)}
              </select></label>
              <label><span>Folder (optional)</span><select value={newFolderId} onChange={(event) => setNewFolderId(event.target.value)}>
                <option value="">No folder</option>
                {state.folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
              </select></label>
              <label><span>Expiry date (optional)</span><input type="date" value={newExpiry} onChange={(event) => setNewExpiry(event.target.value)} /></label>
            </div>
            <footer className="sd-dialog-foot">
              <button type="button" onClick={() => setDialog(null)} disabled={uploading}>Cancel</button>
              <button type="submit" className="primary-save" disabled={uploading}>{uploading ? "Uploading…" : "Upload"}</button>
            </footer>
          </form>
        </div>
      )}
      {dialog === "folder" && (
        <div className="sd-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <form className="sd-dialog" role="dialog" aria-modal="true" aria-labelledby="sd-folder-title" onSubmit={addFolder}>
            <header className="sd-dialog-head"><h2 id="sd-folder-title">New Folder</h2><button type="button" aria-label="Close" onClick={() => setDialog(null)}><X aria-hidden="true" /></button></header>
            <div className="sd-dialog-body"><label><span>Folder name</span><input value={newFolderName} onChange={(event) => setNewFolderName(event.target.value)} required placeholder="e.g. Insurance" /></label></div>
            <footer className="sd-dialog-foot"><button type="button" onClick={() => setDialog(null)}>Cancel</button><button type="submit" className="primary-save">Create Folder</button></footer>
          </form>
        </div>
      )}
      {preview && (
        <div className="sd-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreview(null); }}>
          <div className="sd-dialog" role="dialog" aria-modal="true" aria-labelledby="sd-preview-title">
            <header className="sd-dialog-head"><h2 id="sd-preview-title">Document Details</h2><button type="button" aria-label="Close" onClick={() => setPreview(null)}><X aria-hidden="true" /></button></header>
            <div className="sd-dialog-body sd-preview-body">
              <span className={`sd-file large ${preview.fileType}`}><FileText aria-hidden="true" /></span>
              <strong>{preview.name}</strong>
              <p>{preview.category} · {preview.person}</p>
              <p>Uploaded {displayDate(preview.uploaded)} · Expiry {displayDate(preview.expiryDate)} · {formatSize(preview.sizeBytes)}</p>
              <span className={`sd-status ${preview.status === "Active" ? "active" : preview.status === "Expiring Soon" ? "soon" : "expired"}`}>{preview.status}</span>
            </div>
            <footer className="sd-dialog-foot">
              <button type="button" onClick={() => remove(preview)} className="danger-btn">Delete</button>
              <button type="button" onClick={() => download(preview)} className="primary-save">Open / Download</button>
            </footer>
          </div>
        </div>
      )}

      {toast && <div className="sd-toast" role="status">{toast}</div>}
    </div>
  );
}

export default StaffDocumentsPage;