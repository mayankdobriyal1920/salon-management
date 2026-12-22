"use client";

import { CalendarClock, Download, PersonWalking, Plus } from "lucide-react";
import { AppointmentsSubNav } from "./appointments-subnav";
import "../../styles/appointments-header.css";

interface AppointmentsPageHeaderProps {
  /** Page heading. Defaults to the shared Appointments title. */
  title?: string;
  /** Page sub-heading. Defaults to the shared Appointments subtitle. */
  subtitle?: string;
  /** Opens the new-appointment editor on the current page. */
  onNewAppointment: () => void;
  /** Opens the walk-in editor. Omit to hide the button. */
  onWalkIn?: () => void;
  /** Opens the block-time editor. Omit to hide the button. */
  onBlockTime?: () => void;
  /** Exports the current view to CSV. */
  onExport: () => void;
}

/**
 * Shared header for every Appointments view: title + action buttons on top,
 * the Calendar / List View / Waiting List / No-Show & Cancellations sub nav
 * below. Each page wires the buttons to its own handlers.
 */
export function AppointmentsPageHeader({
  title = "Appointments & Scheduling",
  subtitle = "Book, manage and track all salon appointments in real time.",
  onNewAppointment,
  onWalkIn,
  onBlockTime,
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
          {onWalkIn && (
            <button type="button" onClick={onWalkIn}>
              <PersonWalking className="size-4" aria-hidden="true" /> Walk-in
            </button>
          )}
          {onBlockTime && (
            <button type="button" onClick={onBlockTime}>
              <CalendarClock className="size-4" aria-hidden="true" /> Block Time
            </button>
          )}
          <button type="button" onClick={onExport}>
            <Download className="size-4" aria-hidden="true" /> Export
          </button>
        </div>
      </section>

      <AppointmentsSubNav />
    </>
  );
}