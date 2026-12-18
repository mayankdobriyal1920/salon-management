"use client";
/* eslint-disable @next/next/no-img-element -- staff avatars are static assets / data URLs */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { StaffPageHeader } from "./staff-subnav";
import AddStaffModal, { type NewStaffValues } from "./add-staff-modal";
import {
  avatarUrl,
  buildStaff,
  codeFor,
  SHIFTS,
  STAFF_ROLES,
  STATUS_LABELS,
  STORAGE_KEY,
  type StaffMember,
} from "./staff-overview-page";
import "../../styles/staff-list.css";

const ROWS_OPTIONS = [8, 12, 24];

function StaffListPage() {
  const [staff, setStaff] = useState<StaffMember[]>(buildStaff);
  const [status, setStatus] = useState("All Status");
  const [role, setRole] = useState("All Roles");
  const [shift, setShift] = useState("All Shifts");
  const [query, setQuery] = useState("");
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [sortField, setSortField] = useState<"name" | "shift" | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [modalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        const parsed = stored ? (JSON.parse(stored) as { staff: StaffMember[] }) : null;
        if (active && parsed && Array.isArray(parsed.staff) && parsed.staff.length) setStaff(parsed.staff);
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

  function persist(next: StaffMember[]) {
    setStaff(next);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ staff: next, selected: 1 })); } catch { /* storage unavailable */ }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = staff.filter((member) =>
      (status === "All Status" || STATUS_LABELS[member.status] === status) &&
      (role === "All Roles" || member.role === role) &&
      (shift === "All Shifts" || SHIFTS[member.shift] === shift) &&
      (!q || `${member.name} ${codeFor(member.id)} ${member.phone} ${member.role}`.toLowerCase().includes(q))
    );
    if (!sortField) return list;
    return [...list].sort((a, b) => {
      const av = sortField === "name" ? a.name.toLowerCase() : a.shift;
      const bv = sortField === "name" ? b.name.toLowerCase() : b.shift;
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [staff, status, role, shift, query, sortField, sortAsc]);

  const roles = useMemo(() => [...new Set(staff.map((member) => member.role))].sort(), [staff]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const allChecked = paged.length > 0 && paged.every((member) => checked.has(member.id));

  function toggleSort(field: "name" | "shift") {
    if (sortField === field) setSortAsc(!sortAsc);
    else { setSortField(field); setSortAsc(true); }
  }

  function addNewStaff(values: NewStaffValues) {
    const id = Math.max(0, ...staff.map((member) => member.id)) + 1;
    const entry: StaffMember = {
      id,
      name: values.name,
      role: values.role,
      phone: `${values.countryCode} ${values.mobile}`.trim(),
      email: values.email,
      joined: values.joiningDate,
      commission: values.commission,
      shift: Math.max(0, SHIFTS.indexOf(values.shift)),
      status: 0,
      active: values.active,
      pic: -1,
      avatar: values.photo,
      plan: "DDDDDDO",
      revenue: 0,
      services: values.services.length,
      rating: 4.5,
    };
    persist([...staff, entry]);
    setModalOpen(false);
    showToast(`${values.name} added to Staff List.`);
  }

  function remove(member: StaffMember) {
    if (!window.confirm(`Delete ${member.name} from the staff list?`)) return;
    persist(staff.filter((item) => item.id !== member.id));
    setChecked((prev) => { const next = new Set(prev); next.delete(member.id); return next; });
    showToast(`${member.name} removed.`);
  }

  function exportList() {
    const csv = ["Name,Employee ID,Role,Shift,Status,Commission", ...filtered.map((member) =>
      [member.name, codeFor(member.id), member.role, SHIFTS[member.shift], STATUS_LABELS[member.status], `${member.commission}%`].join(",")
    )].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "salondesk-staff-list.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Staff list exported.");
  }

  return (
    <div className="staff-page">
      <StaffPageHeader
        actions={[
          { label: "Add Staff", icon: Plus, primary: true, onClick: () => setModalOpen(true) },
          { label: "Bulk Import", icon: Upload, onClick: () => showToast("Bulk import requires a staff data file.") },
          { label: "Export", icon: Download, onClick: exportList },
        ]}
      />

      <section className="sl-card">
        <div className="sl-head">
          <div>
            <h2>Staff List ({filtered.length})</h2>
            <p>View, manage and update all staff members.</p>
          </div>
          <div className="sl-toolbar">
            <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} aria-label="Filter by status">
              <option>All Status</option>
              {STATUS_LABELS.map((label) => <option key={label}>{label}</option>)}
            </select>
            <select value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }} aria-label="Filter by role">
              <option>All Roles</option>
              {roles.map((label) => <option key={label}>{label}</option>)}
            </select>
            <select value={shift} onChange={(event) => { setShift(event.target.value); setPage(1); }} aria-label="Filter by shift">
              <option>All Shifts</option>
              {SHIFTS.map((label) => <option key={label}>{label}</option>)}
            </select>
            <label className="sl-search">
              <Search aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search staff by name, ID, phone..." aria-label="Search staff" />
            </label>
          </div>
        </div>

        <div className="sl-table-wrap">
          <table className="sl-table">
            <thead>
              <tr>
                <th className="sl-check">
                  <input type="checkbox" checked={allChecked} onChange={() => setChecked(allChecked ? new Set() : new Set(paged.map((member) => member.id)))} aria-label="Select page" />
                </th>
                <th><button type="button" className="sl-sort" onClick={() => toggleSort("name")}>Staff <ArrowUpDown aria-hidden="true" /></button></th>
                <th>Employee ID</th>
                <th>Role</th>
                <th><button type="button" className="sl-sort" onClick={() => toggleSort("shift")}>Shift <ArrowUpDown aria-hidden="true" /></button></th>
                <th>Joining Date</th>
                <th>Status</th>
                <th>Commission</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((member) => (
                <tr key={member.id}>
                  <td className="sl-check">
                    <input
                      type="checkbox"
                      checked={checked.has(member.id)}
                      onChange={() => setChecked((prev) => {
                        const next = new Set(prev);
                        if (next.has(member.id)) next.delete(member.id);
                        else next.add(member.id);
                        return next;
                      })}
                      aria-label={`Select ${member.name}`}
                    />
                  </td>
                  <td>
                    <span className="sl-person">
                      {avatarUrl(member) ? <img src={avatarUrl(member)!} alt="" /> : <span className="sl-avatar-fallback">{member.name[0]}</span>}
                      <span><strong>{member.name}</strong><small>{member.phone || "—"}</small></span>
                    </span>
                  </td>
                  <td className="sl-id">{codeFor(member.id)}</td>
                  <td><span className="sl-role">{member.role}</span></td>
                  <td>{SHIFTS[member.shift]}</td>
                  <td className="sl-joined"><CalendarDays aria-hidden="true" /> {member.joined ? new Date(`${member.joined}T12:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—"}</td>
                  <td><span className={`sl-status s${member.status}`}>{member.status === 0 || member.status === 3 ? <i /> : null}{STATUS_LABELS[member.status]}{member.status === 1 ? " (15m)" : ""}</span></td>
                  <td className="sl-commission">{member.commission}%</td>
                  <td>
                    <div className="sl-actions">
                      <button type="button" aria-label={`Edit ${member.name}`} onClick={() => showToast(`Editing ${member.name}`)}><Pencil aria-hidden="true" /></button>
                      <button type="button" aria-label={`View ${member.name}`} onClick={() => showToast(`${member.name} · ${member.role} · ${codeFor(member.id)}`)}><Eye aria-hidden="true" /></button>
                      <button type="button" className="danger" aria-label={`Delete ${member.name}`} onClick={() => remove(member)}><Trash2 aria-hidden="true" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {paged.length === 0 && <div className="sl-empty">No staff found.</div>}
        </div>

        <footer className="sl-footer">
          <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} – {Math.min(currentPage * rowsPerPage, filtered.length)} of {filtered.length} staff</span>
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
        <AddStaffModal
          defaultEmployeeId={codeFor(Math.max(0, ...staff.map((member) => member.id)) + 1)}
          roles={STAFF_ROLES}
          services={["Haircut", "Hair Colour", "Beard Trim", "Facial", "Hair Spa", "Manicure", "Pedicure", "De-Tan Facial"]}
          shifts={SHIFTS}
          onClose={() => setModalOpen(false)}
          onSave={addNewStaff}
        />
      )}
      {toast && <div className="sl-toast" role="status">{toast}</div>}
    </div>
  );
}

export default StaffListPage;
