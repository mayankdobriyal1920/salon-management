"use client";

import { useEffect, useState } from "react";
import {
  Check,
  X,
  ArrowRight,
  Scissors,
  Users,
  Phone,
} from "lucide-react";
import { apiFetch, ApiRequestError } from "@/lib/auth-client";
import { useConfirmStore } from "@/store/confirmStore";
import "../../styles/queue.css";

type VisitStatus = "waiting" | "in-service" | "ready-to-pay";

interface QueueItem {
  id: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  customerType: "women" | "men" | "child";
  status: VisitStatus;
  totalPrice: number;
  notes: string | null;
  customerId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  staffId: string | null;
  staffName: string | null;
  resourceId: string | null;
  resourceName: string | null;
  services: Array<{ serviceId: string | null; name: string; price: number; quantity: number }>;
  elapsedMinutes: number | null;
}

const STATUS_LABELS: Record<VisitStatus, string> = {
  waiting: "Waiting",
  "in-service": "In Service",
  "ready-to-pay": "Ready to Pay",
};

const STATUS_COLOR: Record<VisitStatus, string> = {
  waiting: "bg-yellow-100 text-yellow-800",
  "in-service": "bg-blue-100 text-blue-800",
  "ready-to-pay": "bg-green-100 text-green-800",
};

const NEXT_STATUS: Record<VisitStatus, VisitStatus> = {
  waiting: "in-service",
  "in-service": "ready-to-pay",
  "ready-to-pay": "waiting", // cycle back for re-queue if needed
};

function fmtTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${ampm}`;
}

function fmtElapsed(minutes: number | null): string {
  if (minutes == null) return "—";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function QueueBoardPage() {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const confirm = useConfirmStore((store) => store.confirm);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await apiFetch<{ queue: QueueItem[] }>("/api/v1/appointments/queue");
        if (active) setQueue(data.queue);
      } catch (err) {
        if (active) {
          setError(err instanceof ApiRequestError ? err.message : "Could not load queue.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  async function advanceStatus(appt: QueueItem) {
    const next = NEXT_STATUS[appt.status];
    try {
      await apiFetch(`/api/v1/appointments/${appt.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      setQueue((prev) => prev.map((a) =>
        a.id === appt.id ? { ...a, status: next } : a
      ));
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Failed to update status.");
    }
  }

  async function cancelOrNoShow(appt: QueueItem, type: "cancelled" | "no-show") {
    const confirmed = await confirm({
      title: type === "cancelled" ? "Cancel visit?" : "Mark as no-show?",
      message: type === "cancelled"
        ? "This visit will be cancelled. No charge will be created."
        : "Mark as no-show? The customer did not arrive. No charge will be created.",
      confirmLabel: type === "cancelled" ? "Cancel" : "No-show",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/v1/appointments/${appt.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: type }),
      });
      setQueue((prev) => prev.filter((a) => a.id !== appt.id));
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Failed to update visit.");
    }
  }

  async function completeVisit(appt: QueueItem) {
    try {
      await apiFetch(`/api/v1/appointments/${appt.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "completed" }),
      });
      setQueue((prev) => prev.filter((a) => a.id !== appt.id));
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Failed to complete visit.");
    }
  }

  if (loading) {
    return (
      <div className="queue-loading">
        <div className="queue-spinner"></div>
        <p>Loading queue…</p>
      </div>
    );
  }

  const waiting = queue.filter((q) => q.status === "waiting");
  const inService = queue.filter((q) => q.status === "in-service");
  const readyToPay = queue.filter((q) => q.status === "ready-to-pay");

  return (
    <div className="queue-page">
      <header className="queue-header">
        <div className="queue-header-left">
          <h1>Queue Board</h1>
          <p>Today’s visits — waiting → in service → ready to pay → completed</p>
        </div>
        <div className="queue-header-right">
          <button
            type="button"
            className="queue-refresh"
            onClick={() => window.location.reload()}
            aria-label="Refresh"
          >
            ↻
          </button>
        </div>
      </header>

      {error && (
        <div className="queue-error" role="alert">{error}</div>
      )}

      <div className="queue-columns">
        {/* Waiting column */}
        <div className="queue-column">
          <div className="queue-column-header">
            <h2>Waiting</h2>
            <span className="queue-count">{waiting.length}</span>
          </div>
          <div className="queue-column-cards">
            {waiting.length === 0 && (
              <div className="queue-empty">No one waiting</div>
            )}
            {waiting.map((appt) => (
              <VisitCard
                key={appt.id}
                appt={appt}
                onAdvance={() => advanceStatus(appt)}
                onCancelOrNoShow={(type) => cancelOrNoShow(appt, type)}
                onComplete={() => completeVisit(appt)}
              />
            ))}
          </div>
        </div>

        {/* In service column */}
        <div className="queue-column">
          <div className="queue-column-header">
            <h2>In Service</h2>
            <span className="queue-count">{inService.length}</span>
          </div>
          <div className="queue-column-cards">
            {inService.length === 0 && (
              <div className="queue-empty">No one in service</div>
            )}
            {inService.map((appt) => (
              <VisitCard
                key={appt.id}
                appt={appt}
                onAdvance={() => advanceStatus(appt)}
                onCancelOrNoShow={(type) => cancelOrNoShow(appt, type)}
                onComplete={() => completeVisit(appt)}
              />
            ))}
          </div>
        </div>

        {/* Ready to pay column */}
        <div className="queue-column">
          <div className="queue-column-header">
            <h2>Ready to Pay</h2>
            <span className="queue-count">{readyToPay.length}</span>
          </div>
          <div className="queue-column-cards">
            {readyToPay.length === 0 && (
              <div className="queue-empty">No one waiting to pay</div>
            )}
            {readyToPay.map((appt) => (
              <VisitCard
                key={appt.id}
                appt={appt}
                onAdvance={() => advanceStatus(appt)}
                onCancelOrNoShow={(type) => cancelOrNoShow(appt, type)}
                onComplete={() => completeVisit(appt)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface VisitCardProps {
  appt: QueueItem;
  onAdvance: () => void;
  onCancelOrNoShow: (type: "cancelled" | "no-show") => void;
  onComplete: () => void;
}

function VisitCard({ appt, onAdvance, onCancelOrNoShow, onComplete }: VisitCardProps) {
  const statusColor = STATUS_COLOR[appt.status];
  const isWaiting = appt.status === "waiting";
  const isInService = appt.status === "in-service";
  const isReadyToPay = appt.status === "ready-to-pay";

  return (
    <article className={`queue-card ${appt.status}`}>
      <div className="queue-card-header">
        <span className="queue-badge">{STATUS_LABELS[appt.status]}</span>
        <span className="queue-time">{fmtTime(appt.startTime)}</span>
        {appt.elapsedMinutes != null && (
          <span className="queue-elapsed">{fmtElapsed(appt.elapsedMinutes)}</span>
        )}
      </div>

      <div className="queue-card-body">
        <h3 className="queue-customer">{appt.customerName || "Walk-in"}</h3>
        {appt.customerPhone && (
          <p className="queue-phone">
            <Phone className="size-4" aria-hidden="true" /> {appt.customerPhone}
          </p>
        )}
        <p className="queue-services">
          {appt.services.map((s) => s.name).join(", ") || "No services"}
        </p>
        {appt.staffName && (
          <p className="queue-staff">
            <Users className="size-4" aria-hidden="true" /> {appt.staffName}
          </p>
        )}
        {appt.resourceName && (
          <p className="queue-chair">
            <Scissors className="size-4" aria-hidden="true" /> {appt.resourceName}
          </p>
        )}
      </div>

      <div className="queue-card-footer">
        {isWaiting && (
          <button
            type="button"
            className="queue-btn-advance"
            onClick={onAdvance}
            aria-label="Start service"
          >
            <ArrowRight className="size-4" aria-hidden="true" /> Start
          </button>
        )}
        {isInService && (
          <button
            type="button"
            className="queue-btn-advance"
            onClick={onAdvance}
            aria-label="Mark ready to pay"
          >
            <Check className="size-4" aria-hidden="true" /> Ready to Pay
          </button>
        )}
        {isReadyToPay && (
          <button
            type="button"
            className="queue-btn-complete"
            onClick={onComplete}
            aria-label="Complete visit"
          >
            <Check className="size-4" aria-hidden="true" /> Complete
          </button>
        )}

        <div className="queue-btn-cancel-group">
          <button
            type="button"
            className="queue-btn-cancel"
            onClick={() => onCancelOrNoShow("cancelled")}
            aria-label="Cancel visit"
          >
            <X className="size-3" aria-hidden="true" /> Cancel
          </button>
          <button
            type="button"
            className="queue-btn-cancel queue-btn-cancel-noshow"
            onClick={() => onCancelOrNoShow("no-show")}
            aria-label="Mark as no-show"
          >
            <X className="size-3" aria-hidden="true" /> No-show
          </button>
        </div>
      </div>
    </article>
  );
}