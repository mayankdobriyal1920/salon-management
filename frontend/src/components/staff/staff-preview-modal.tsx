"use client";
/* eslint-disable @next/next/no-img-element -- staff photo comes from R2 */

import { useEffect, useRef, useState } from "react";
import { CalendarDays, Gift, Scissors, UserRound, X } from "lucide-react";
import type { ApiStaff } from "@/lib/staff";
import { avatarColor } from "@/lib/avatarColor";
import "../../styles/staff-preview-modal.css";

const TABS = [
  { label: "Basic Details", icon: UserRound },
  { label: "Services", icon: Scissors },
  { label: "Shift & Schedule", icon: CalendarDays },
  { label: "Commission", icon: Gift },
] as const;

type Tab = (typeof TABS)[number]["label"];

/** Read-only staff preview in a modal with tabbed details. */
export function StaffPreviewModal({
  member,
  services,
  onClose,
  onEdit,
}: {
  member: ApiStaff;
  services: Array<{ id: string; name: string }>;
  onClose: () => void;
  onEdit: () => void;
}) {
  const [tab, setTab] = useState<Tab>("Basic Details");
  const dialogRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    restoreRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLElement>(".spv-close")?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled])"),
      ).filter((element) => element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      restoreRef.current?.focus?.();
    };
  }, [onClose]);

  const assigned = services.filter((service) =>
    member.services.some((entry) => String(entry.id) === service.id),
  );

  function row(label: string, value: React.ReactNode) {
    return (
      <div className="spv-row">
        <span>{label}</span>
        <strong>{value || "—"}</strong>
      </div>
    );
  }

  return (
    <div className="spv-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="spv-dialog" role="dialog" aria-modal="true" aria-labelledby="spv-title" ref={dialogRef}>
        <header className="spv-head">
          {member.photoUrl
            ? <img className="spv-photo" src={member.photoUrl} alt="" />
            : <span className="spv-avatar" style={{ backgroundColor: avatarColor(member.id) }}>{member.name[0]}</span>}
          <div className="spv-identity">
            <h2 id="spv-title">{member.name}</h2>
            <p>{member.employeeCode} <span aria-hidden="true">•</span> {member.staffType} <span aria-hidden="true">•</span> {member.isActive ? "Active" : "Inactive"}</p>
          </div>
          <button type="button" className="spv-close" aria-label="Close preview" onClick={onClose}><X aria-hidden="true" /></button>
        </header>

        <nav className="spv-tabs" aria-label="Staff detail sections">
          {TABS.map(({ label, icon: Icon }) => (
            <button key={label} type="button" className={tab === label ? "active" : ""} aria-pressed={tab === label} onClick={() => setTab(label)}>
              <Icon aria-hidden="true" /> {label}
            </button>
          ))}
        </nav>

        <div className="spv-body">
          {tab === "Basic Details" && (
            <div className="spv-card">
              {row("Full Name", member.name)}
              {row("Employee ID", member.employeeCode)}
              {row("Mobile", `${member.countryCode} ${member.phone}`)}
              {row("Email", member.email)}
              {row("Gender", member.gender)}
              {row("Date of Birth", member.dob)}
              {row("Joining Date", member.joiningDate)}
              {row("Status", member.isActive ? "Active" : "Inactive")}
            </div>
          )}
          {tab === "Services" && (
            <div className="spv-card">
              {assigned.length === 0 ? (
                <p className="spv-empty">No services assigned yet.</p>
              ) : (
                assigned.map((service) => row(service.name, "Assigned"))
              )}
            </div>
          )}
          {tab === "Shift & Schedule" && (
            <div className="spv-card">
              {row("Default Shift", member.shift)}
              {row("Working Days", member.workingDays.join(", "))}
            </div>
          )}
          {tab === "Commission" && (
            <div className="spv-card">
              {row("Service Commission", `${member.commission}%`)}
              {row("Product Commission", `${member.productCommission}%`)}
              {row("Monthly Sales Target", `₹${member.salesTarget.toLocaleString("en-IN")}`)}
              {row("Target Bonus", `₹${member.targetBonus.toLocaleString("en-IN")}`)}
            </div>
          )}
        </div>

        <footer className="spv-foot">
          <button type="button" onClick={onClose}>Close</button>
          <button type="button" className="spv-edit" onClick={onEdit}>Edit Staff</button>
        </footer>
      </div>
    </div>
  );
}

export default StaffPreviewModal;
