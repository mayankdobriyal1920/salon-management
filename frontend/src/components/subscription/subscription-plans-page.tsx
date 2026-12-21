"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, Loader2, Lock } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import {
  ApiRequestError,
  apiFetch,
  getToken,
  publicFetch,
} from "@/lib/auth-client";
import { formatINR } from "@/lib/format";
import { getPaddleInstance, setCheckoutHandlers } from "@/lib/paddle";
import "../../styles/subscription-plans.css";

type Plan = {
  id: string;
  code: string;
  name: string;
  price: number;
  currency: string;
  billingCycle: string;
  durationMonths: number;
  features: Record<string, boolean>;
};

// Display order for the feature gates; the API sends camelCase keys.
const FEATURE_LABELS: ReadonlyArray<readonly [string, string]> = [
  ["dashboard", "Dashboard"],
  ["appointments", "Appointments"],
  ["customers", "Customer Management"],
  ["services", "Services"],
  ["staff", "Staff Management"],
  ["billing", "Billing & POS"],
  ["inventory", "Inventory"],
  ["reportsAnalytics", "Reports & Analytics"],
  ["marketingDashboard", "Marketing Dashboard"],
];

function priceLabel(plan: Plan): string {
  if (plan.price <= 0) return "Free";
  return formatINR(plan.price, { wholeRupees: Number.isInteger(plan.price) });
}

function cycleLabel(plan: Plan): string {
  return plan.billingCycle === "yearly" ? "/year" : "/month";
}

function durationLabel(plan: Plan): string {
  return plan.durationMonths === 1
    ? "Valid for 1 month"
    : `Valid for ${plan.durationMonths} months`;
}

export function SubscriptionPlansPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState("");
  const [submittingCode, setSubmittingCode] = useState<string | null>(null);
  const [chooseError, setChooseError] = useState("");
  const [paymentMessage, setPaymentMessage] = useState("");
  // Bumping this re-runs the load effect (Try Again button).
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
          apiFetch<{ subscription: unknown }>("/api/v1/subscriptions/current"),
          publicFetch<{ plans: Plan[] }>("/api/v1/subscriptions/plans"),
        ]);
        if (!active) return;
        // Already subscribed (e.g. revisiting this page) — go straight in.
        if (current.subscription) {
          router.replace("/dashboard");
          return;
        }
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
            : "Unable to load plans right now.",
        );
        setStatus("error");
      }
    })();
    return () => {
      active = false;
    };
  }, [reloadKey, router]);

  async function choosePlan(plan: Plan) {
    if (submittingCode) return;
    setSubmittingCode(plan.code);
    setChooseError("");
    setPaymentMessage("");

    try {
      if (plan.code === "free") {
        // No payment — activate directly through the API.
        await apiFetch("/api/v1/subscriptions/subscribe", {
          method: "POST",
          body: JSON.stringify({ planCode: plan.code }),
        });
        router.push("/dashboard");
        return;
      }

      // Paid plans: the server creates a Paddle transaction bound to this
      // salon; the client only opens it, it never chooses a price itself.
      const { transactionId } = await apiFetch<{ transactionId: string }>(
        "/api/v1/subscriptions/checkout",
        {
          method: "POST",
          body: JSON.stringify({ planCode: plan.code }),
        },
      );
      const paddle = await getPaddleInstance();
      if (!paddle) throw new Error("Unable to load the payment checkout.");

      // Paddle's client-side event fires before our signed webhook has
      // provisioned the plan, so poll /current until it appears.
      setCheckoutHandlers({
        onCompleted: () => {
          setPaymentMessage("Payment received — confirming your plan…");
          void (async () => {
            for (let attempt = 0; attempt < 20; attempt += 1) {
              await new Promise<void>((resolve) =>
                window.setTimeout(resolve, 1500),
              );
              try {
                const { subscription } = await apiFetch<{
                  subscription: unknown;
                }>("/api/v1/subscriptions/current");
                if (subscription) {
                  setCheckoutHandlers({});
                  router.push("/dashboard");
                  return;
                }
              } catch {
                // Keep polling; a transient error is not a failed payment.
              }
            }
            setPaymentMessage(
              "Payment received. We're still confirming — please refresh shortly.",
            );
            setSubmittingCode(null);
          })();
        },
        onClosed: () => {
          setCheckoutHandlers({});
          setSubmittingCode(null);
        },
        onError: (message) => {
          setCheckoutHandlers({});
          setChooseError(message);
          setSubmittingCode(null);
        },
      });

      setPaymentMessage("Complete your payment in the checkout window…");
      paddle.Checkout.open({
        transactionId,
        settings: { variant: "one-page" },
      });
    } catch (cause) {
      setCheckoutHandlers({});
      if (cause instanceof ApiRequestError && cause.status === 401) {
        router.replace("/login");
        return;
      }
      setChooseError(
        cause instanceof ApiRequestError
          ? cause.message
          : "Unable to start checkout. Please try again.",
      );
      setSubmittingCode(null);
    }
  }

  return (
    <div className="sp-layout">
      <div className="sp-brand">
        <Logo width={40} height={40} />
        <span>
          Salon<span className="sp-brand-purple">Desk</span>
        </span>
      </div>

      <header className="sp-head">
        <h1>Choose your plan</h1>
        <p>
          Your salon is ready. Picking a plan is required to open your
          dashboard — even the free one.
        </p>
      </header>

      {chooseError && (
        <p className="sp-alert" role="alert">
          {chooseError}
        </p>
      )}
      {paymentMessage && (
        <p className="sp-notice" role="status">
          <Loader2 size={17} className="sp-spin" aria-hidden="true" />
          {paymentMessage}
        </p>
      )}

      {status === "loading" && (
        <div className="sp-status" role="status">
          <Loader2 size={22} className="sp-spin" aria-hidden="true" />
          Loading plans…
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
        <section className="sp-cards" aria-label="Subscription plans">
          {plans.map((plan) => {
            const busy = submittingCode === plan.code;
            return (
              <article key={plan.id} className="sp-card">
                <h2 className="sp-plan-name">{plan.name}</h2>
                <div className="sp-price-row">
                  <span className="sp-price">{priceLabel(plan)}</span>
                  {plan.price > 0 && (
                    <span className="sp-per">{cycleLabel(plan)}</span>
                  )}
                </div>
                <p className="sp-duration">{durationLabel(plan)}</p>

                <div className="sp-divider" aria-hidden="true" />

                <ul className="sp-features">
                  {FEATURE_LABELS.map(([key, label]) => {
                    const unlocked = plan.features[key] === true;
                    return (
                      <li
                        key={key}
                        className={
                          unlocked ? "sp-feature sp-feature-yes" : "sp-feature sp-feature-no"
                        }
                      >
                        {unlocked ? (
                          <Check size={16} aria-hidden="true" />
                        ) : (
                          <Lock size={16} aria-hidden="true" />
                        )}
                        <span>{label}</span>
                        {!unlocked && (
                          <span className="sp-locked-tag">Not included</span>
                        )}
                      </li>
                    );
                  })}
                </ul>

                <button
                  type="button"
                  className="sp-choose"
                  disabled={submittingCode !== null}
                  onClick={() => void choosePlan(plan)}
                >
                  {busy && <Loader2 size={18} className="sp-spin" aria-hidden="true" />}
                  {busy ? "Activating…" : `Choose ${plan.name}`}
                </button>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}