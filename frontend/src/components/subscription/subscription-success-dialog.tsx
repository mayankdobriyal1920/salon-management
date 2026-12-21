"use client";

import { CheckCircle2, X } from "lucide-react";
import {
  formatValidUntil,
  type CurrentSubscription,
} from "@/lib/subscriptions";
import "../../styles/subscription-success.css";

export function SubscriptionSuccessDialog({
  subscription,
  title = "Plan activated!",
  onClose,
}: {
  subscription: CurrentSubscription;
  title?: string;
  onClose: () => void;
}) {
  return (
    <div
      className="ssd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ssd-title"
    >
      <div className="ssd-card">
        <button
          type="button"
          className="ssd-close"
          onClick={onClose}
          aria-label="Close"
        >
          <X size={18} aria-hidden="true" />
        </button>
        <span className="ssd-icon">
          <CheckCircle2 size={44} aria-hidden="true" />
        </span>
        <h2 id="ssd-title">{title}</h2>
        <p className="ssd-text">
          Your <strong>{subscription.plan.name}</strong> plan is now active.
        </p>
        <p className="ssd-meta">
          Valid till {formatValidUntil(subscription.expiresAt)} ·{" "}
          {subscription.daysRemaining} days left
        </p>
        <button type="button" className="ssd-primary" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
