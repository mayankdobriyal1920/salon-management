"use client";
/* eslint-disable @next/next/no-img-element -- staff avatars come from R2 / fallback initials */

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
import { apiFetch } from "@/lib/auth-client";
import { nextEmployeeCode, type ApiStaff } from "@/lib/staff";
import { SHIFTS } from "./staff-overview-page";
import "../../styles/staff-list.css";

const ROWS_OPTIONS = [8, 12, 24];

function StaffListPage() {
  const [staff, setStaff] = useState<ApiStaff[]>([]);
  const [serviceOptions, setServiceOptions] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("All Status");
  const [shift, setShift] = useState("All Shifts");
  const [query, setQuery] = useState("");
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [sortField, setSortField] = useState<"name" | "shift" | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [modalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    // Use a named function + a direct call. An inline `void (async () => {…})()`
    // was dropped by the bundler from the client build, so the staff + services
    // APIs never fired on page load (the effect compiled to `() => () => {}`).
    async function load() {
      try {
        const data = await apiFetch<{ staff: ApiStaff[] }>("/api/v1/staff");
        if (active) setStaff(data.staff);
      } catch (err) {
        if (active) showToast(err instanceof Error ? err.message : "Could not load staff.");
      } finally {
        if (active) setLoading(false);
      }
      // Services power the Add Staff modal checkboxes; failure is non-fatal.
      try {
        const data = await apiFetch<{ services?: Array<{ id: string; name: string }> }>(
          "/api/v1/onboarding/status",
        );
        if (active && Array.isArray(data.services)) setServiceOptions(data.services);
      } catch { /* no services offered yet */ }
    }
    load();
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = staff.filter((member) =>
      (status === "All Status" || (status === "Active") === member.isActive) &&
      (shift === "All Shifts" || member.shift === shift) &&
      (!q || `${member.name} ${member.employeeCode} ${member.phone}`.toLowerCase().includes(q))
    );
    if (!sortField) return list;
    return [...list].sort((a, b) => {
      const av = sortField === "name" ? a.name.toLowerCase() : (a.shift ?? "").toLowerCase();
      const bv = sortField === "name" ? b.name.toLowerCase() : (b.shift ?? "").toLowerCase();
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [staff, status, shift, query, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const allChecked = paged.length > 0 && paged.every((member) => checked.has(member.id));

  function toggleSort(field: "name" | "shift") {
    if (sortField === field) setSortAsc(!sortAsc);
    else { setSortField(field); setSortAsc(true); }
  }

  /** Creates the staff member via POST /api/v1/staff (multipart: fields + photo). */
  async function addNewStaff(values: NewStaffValues) {
    const form = new FormData();
    form.set("name", values.name);
    form.set("employeeCode", values.employeeId);
    form.set("countryCode", values.countryCode);
    form.set("mobile", values.mobile);
    form.set("email", values.email);
    form.set("gender", values.gender);
    form.set("dob", values.dob);
    form.set("joiningDate", values.joiningDate);
    form.set("active", String(values.active));
    form.set("staffType", values.staffType);
    form.set("serviceIds", JSON.stringify(values.serviceIds));
    form.set("shift", values.shift);
    form.set("workingDays", JSON.stringify(values.workingDays));
    form.set("commission", String(values.commission));
    form.set("productCommission", String(values.productCommission));
    form.set("target", String(values.target));
    form.set("bonus", String(values.bonus));
    if (values.photoFile) form.set("photo", values.photoFile);

    const data = await apiFetch<{ staff: ApiStaff }>("/api/v1/staff", {
      method: "POST",
      body: form,
    });
    setStaff((prev) => [...prev, data.staff]);
    setModalOpen(false);
    showToast(`${values.name} added to Staff List.`);
  }

  async function remove(member: ApiStaff) {
    if (!window.confirm(`Delete ${member.name} from the staff list?`)) return;
    try {
      await apiFetch(`/api/v1/staff/${member.id}`, { method: "DELETE" });
      setStaff((prev) => prev.filter((item) => item.id !== member.id));
      setChecked((prev) => { const next = new Set(prev); next.delete(member.id); return next; });
      showToast(`${member.name} removed.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete staff member.");
    }
  }

  function exportList() {
    const csv = ["Name,Employee ID,Shift,Status,Commission", ...filtered.map((member) =>
      [member.name, member.employeeCode, member.shift ?? "", member.isActive ? "Active" : "Inactive", `${member.commission}%`].join(",")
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
              <option>Active</option>
              <option>Inactive</option>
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
                <th><button type="button" className="sl-sort" onClick={() => toggleSort("shift")}>Shift <ArrowUpDown aria-hidden="true" /></button></th>
                <th>Services</th>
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
                      {member.photoUrl ? <img src={member.photoUrl} alt="" /> : <span className="sl-avatar-fallback">{member.name[0]}</span>}
                      <span><strong>{member.name}</strong><small>{member.phone || "—"}</small></span>
                    </span>
                  </td>
                  <td className="sl-id">{member.employeeCode}</td>
                  <td>{member.shift || "—"}</td>
                  <td>
                    {member.services.length === 0 ? (
                      "—"
                    ) : (
                      <span
                        className="sl-services"
                        title={member.services.map((service) => service.name).join(", ")}
                      >
                        {member.services.slice(0, 2).map((service) => (
                          <span className="sl-service-pill" key={service.id}>{service.name}</span>
                        ))}
                        {member.services.length > 2 && (
                          <span className="sl-service-pill more">+{member.services.length - 2}</span>
                        )}
                      </span>
                    )}
                  </td>
                  <td className="sl-joined"><CalendarDays aria-hidden="true" /> {member.joiningDate ? new Date(`${member.joiningDate}T12:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—"}</td>
                  <td><span className={`sl-status ${member.isActive ? "s0" : "s3"}`}><i />{member.isActive ? "Active" : "Inactive"}</span></td>
                  <td className="sl-commission">{member.commission}%</td>
                  <td>
                    <div className="sl-actions">
                      <button type="button" aria-label={`Edit ${member.name}`} onClick={() => showToast(`Editing ${member.name}`)}><Pencil aria-hidden="true" /></button>
                      <button type="button" aria-label={`View ${member.name}`} onClick={() => showToast(`${member.name} · ${member.employeeCode}`)}><Eye aria-hidden="true" /></button>
                      <button type="button" className="danger" aria-label={`Delete ${member.name}`} onClick={() => remove(member)}><Trash2 aria-hidden="true" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {paged.length === 0 && (
            <div className="sl-empty">{loading ? "Loading staff…" : "No staff found."}</div>
          )}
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
          defaultEmployeeId={nextEmployeeCode(staff)}
          services={serviceOptions}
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