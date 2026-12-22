"use client";

import { Download, Plus } from "lucide-react";
import { AppointmentsSubNav } from "./appointments-subnav";
import "../../styles/appointments-header.css";

interface AppointmentsPageHeaderProps {
  /** Page heading. Defaults to the shared Appointments title. */
  title?: string;
  /** Page sub-heading. Defaults to the shared Appointments subtitle. */
  subtitle?: string;
  /** Opens the new-appointment wizard on the current page. */
  onNewAppointment: () => void;
  /** Exports the current view to CSV. */
  onExport: () => void;
}

/**
 * Shared header for every Appointments view: title + action buttons on top,
 * the Calendar / List View sub nav below. Each page wires the buttons to its
 * own handlers.
 */
export function AppointmentsPageHeader({
  title = "Appointments & Scheduling",
  subtitle = "Book, manage and track all salon appointments in real time.",
  onNewAppointment,
  onExport,
}: AppointmentsPageHeaderProps) {
  return (
    <>
      <section className="appointments-page-head">
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        <div className="appointments-head-actions">
          <button
            type="button"
            className="appointments-primary"
            onClick={onNewAppointment}
          >
            <Plus className="size-4" aria-hidden="true" /> New Appointment
          </button>
          <button type="button" onClick={onExport}>
            <Download className="size-4" aria-hidden="true" /> Export
          </button>
        </div>
      </section>

      <AppointmentsSubNav />
    </>
  );
}