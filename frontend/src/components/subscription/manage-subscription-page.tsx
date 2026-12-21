"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, Loader2, Lock } from "lucide-react";
import {
  ApiRequestError,
  apiFetch,
  getToken,
  publicFetch,
} from "@/lib/auth-client";
import { checkoutAndWait } from "@/lib/paddle";
import { formatINR } from "@/lib/format";
import {
  FEATURE_LABELS,
  formatValidUntil,
  type CurrentSubscription,
  type Plan,
} from "@/lib/subscriptions";
import { SubscriptionSuccessDialog } from "@/components/subscription/subscription-success-dialog";
import "../../styles/subscription-plans.css";
import "../../styles/manage-subscription.css";

function priceLabel(plan: Plan): string {
  if (plan.price <= 0) return "Free";
  return formatINR(plan.price, { wholeRupees: Number.isInteger(plan.price) });
}

export function ManageSubscriptionPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscription, setSubscription] = useState<CurrentSubscription | null>(
    null
  );
  const [freeUsed, setFreeUsed] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState("");
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [successSub, setSuccessSub] = useState<CurrentSubscription | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    let active = true;
    void (async () => {
      try {
        const [current, catalog] = await Promise.all([
          apiFetch<{ subscription: CurrentSubscription | null; freeUsed: boolean }>(
            "/api/v1/subscriptions/current",
          ),
          publicFetch<{ plans: Plan[] }>("/api/v1/subscriptions/plans"),
        ]);
        if (!active) return;
        setSubscription(current.subscription);
        setFreeUsed(Boolean(current.freeUsed));
        setPlans(catalog.plans);
        setStatus("ready");
      } catch (cause) {
        if (!active) return;
        if (cause instanceof ApiRequestError && cause.status === 401) {
          router.replace("/login");
          return;
        }
        setLoadError(
          cause instanceof ApiRequestError
            ? cause.message
            : "Unable to load your subscription right now.",
        );
        setStatus("error");
      }
    })();
    return () => {
      active = false;
    };
  }, [reloadKey, router]);

  async function switchPlan(plan: Plan) {
    if (busyCode) return;
    setBusyCode(plan.code);
    setMessage("");
    setActionError("");
    try {
      if (plan.code === "free") {
        await apiFetch("/api/v1/subscriptions/subscribe", {
          method: "POST",
          body: JSON.stringify({ planCode: "free" }),
        });
        // Recall the current-plan API before showing success.
        const { subscription } = await apiFetch<{
          subscription: CurrentSubscription | null;
        }>("/api/v1/subscriptions/current");
        if (subscription) setSuccessSub(subscription);
      } else {
        // The helper already re-fetches /current after the signed webhook.
        const updated = await checkoutAndWait(plan.code, setMessage);
        setSuccessSub(updated);
      }
      setReloadKey((key) => key + 1);
    } catch (cause) {
      setActionError(
        cause instanceof ApiRequestError
          ? cause.message
          : cause instanceof Error
            ? cause.message
            : "Unable to change the plan. Please try again.",
      );
    } finally {
      setBusyCode(null);
    }
  }

  return (
    <div className="ms-layout">
      <Link href="/dashboard" className="ms-back">
        <ArrowLeft size={17} aria-hidden="true" /> Back to Dashboard
      </Link>

      <header className="ms-head">
        <h1>Manage Subscription</h1>
        <p>Switch plans any time. Your new plan starts immediately.</p>
      </header>

      {actionError && (
        <p className="sp-alert" role="alert">
          {actionError}
        </p>
      )}
      {message && (
        <p className="sp-notice" role="status">
          {busyCode && <Loader2 size={17} className="sp-spin" aria-hidden="true" />}
          {message}
        </p>
      )}

      {status === "loading" && (
        <div className="sp-status" role="status">
          <Loader2 size={22} className="sp-spin" aria-hidden="true" />
          Loading your plan…
        </div>
      )}

      {status === "error" && (
        <div className="sp-status">
          <p>{loadError}</p>
          <button
            type="button"
            className="sp-retry"
            onClick={() => {
              setStatus("loading");
              setLoadError("");
              setReloadKey((key) => key + 1);
            }}
          >
            Try Again
          </button>
        </div>
      )}

      {status === "ready" && (
        <>
          <section className="ms-current" aria-label="Current plan">
            <div>
              <p className="ms-current-label">Your current plan</p>
              <h2>{subscription?.plan.name ?? "No active plan"}</h2>
              <p className="ms-current-meta">
                {subscription
                  ? `Valid till ${formatValidUntil(subscription.expiresAt)} · ${subscription.daysRemaining} days left · ${subscription.autoRenew ? "Auto-renew on" : "Auto-renew off"}`
                  : "Choose a plan below to continue."}
              </p>
            </div>
            {subscription && (
              <div className="ms-current-price">
                {priceLabel(subscription.plan)}
                {subscription.plan.price > 0 && (
                  <span>
                    /{subscription.plan.billingCycle === "yearly" ? "year" : "month"}
                  </span>
                )}
              </div>
            )}
          </section>

          <section className="sp-cards" aria-label="Available plans">
            {plans.map((plan) => {
              const isCurrent = subscription?.plan.code === plan.code;
              const freeBlocked = plan.code === "free" && freeUsed;
              const busy = busyCode === plan.code;
              const disabled = isCurrent || freeBlocked || busyCode !== null;

              return (
                <article key={plan.id} className="sp-card">
                  <div className="ms-plan-head">
                    <h3 className="sp-plan-name">{plan.name}</h3>
                    {isCurrent && <span className="ms-current-badge">Current</span>}
                  </div>
                  <div className="sp-price-row">
                    <span className="sp-price">{priceLabel(plan)}</span>
                    {plan.price > 0 && (
                      <span className="sp-per">
                        /{plan.billingCycle === "yearly" ? "year" : "month"}
                      </span>
                    )}
                  </div>
                  <p className="sp-duration">
                    {plan.durationMonths === 1
                      ? "Valid for 1 month"
                      : `Valid for ${plan.durationMonths} months`}
                  </p>

                  <div className="sp-divider" aria-hidden="true" />

                  <ul className="sp-features">
                    {FEATURE_LABELS.map(([key, label]) => {
                      const unlocked = plan.features[key] === true;
                      return (
                        <li
                          key={key}
                          className={
                            unlocked
                              ? "sp-feature sp-feature-yes"
                              : "sp-feature sp-feature-no"
                          }
                        >
                          {unlocked ? (
                            <Check size={16} aria-hidden="true" />
                          ) : (
                            <Lock size={16} aria-hidden="true" />
                          )}
                          <span>{label}</span>
                        </li>
                      );
                    })}
                  </ul>

                  <button
                    type="button"
                    className="sp-choose"
                    disabled={disabled}
                    onClick={() => void switchPlan(plan)}
                  >
                    {busy && (
                      <Loader2 size={18} className="sp-spin" aria-hidden="true" />
                    )}
                    {isCurrent
                      ? "Current plan"
                      : freeBlocked
                        ? "Free plan already used"
                        : busy
                          ? "Switching…"
                          : `Switch to ${plan.name}`}
                  </button>
                </article>
              );
            })}
          </section>

          {freeUsed && (
            <p className="ms-note">
              The one-month free plan has already been used for this salon and
              cannot be activated again.
            </p>
          )}
        </>
      )}

      {successSub && (
        <SubscriptionSuccessDialog
          subscription={successSub}
          title="Plan updated!"
          onClose={() => {
            setSuccessSub(null);
            router.push("/manage-subscription");
          }}
        />
      )}
    </div>
  );
}
