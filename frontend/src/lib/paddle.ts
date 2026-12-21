"use client";

import {
  CheckoutEventNames,
  initializePaddle,
  type Paddle,
  type PaddleEventData,
} from "@paddle/paddle-js";
import { apiFetch } from "@/lib/auth-client";
import type { CurrentSubscription } from "@/lib/subscriptions";

// Paddle.js is loaded from its CDN once and reused for every checkout.
// Handlers are swappable so the plan page can react to the active checkout.
type CheckoutHandlers = {
  onCompleted?: (transactionId: string) => void;
  onClosed?: () => void;
  onError?: (message: string) => void;
};

let instancePromise: Promise<Paddle | undefined> | null = null;
let handlers: CheckoutHandlers = {};

export function setCheckoutHandlers(next: CheckoutHandlers): void {
  handlers = next;
}

export function getPaddleInstance(): Promise<Paddle | undefined> {
  if (!instancePromise) {
    instancePromise = initializePaddle({
      environment:
        process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT === "sandbox"
          ? "sandbox"
          : "production",
      token: process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN || "",
      eventCallback: (event: PaddleEventData) => {
        switch (event.name) {
          case CheckoutEventNames.CHECKOUT_COMPLETED:
            if (event.data?.transaction_id) {
              handlers.onCompleted?.(event.data.transaction_id);
            }
            break;
          case CheckoutEventNames.CHECKOUT_CLOSED:
            handlers.onClosed?.();
            break;
          case CheckoutEventNames.CHECKOUT_ERROR:
          case CheckoutEventNames.CHECKOUT_FAILED:
            handlers.onError?.(
              event.detail || "Payment could not be completed.",
            );
            break;
          default:
            break;
        }
      },
    });
  }
  return instancePromise;
}

/** Create a server-bound transaction, open the overlay, and wait until our
 *  signed webhook has actually provisioned the new plan. Resolves with the
 *  freshly re-fetched current plan; rejects if the user closes checkout,
 *  Paddle errors, or confirmation times out. */
export function checkoutAndWait(
  planCode: string,
  onMessage: (message: string) => void,
): Promise<CurrentSubscription> {
  return (async () => {
    const { transactionId } = await apiFetch<{ transactionId: string }>(
      "/api/v1/subscriptions/checkout",
      {
        method: "POST",
        body: JSON.stringify({ planCode }),
      },
    );
    const paddle = await getPaddleInstance();
    if (!paddle) throw new Error("Unable to load the payment checkout.");

    return new Promise<CurrentSubscription>((resolve, reject) => {
      let settled = false;
      const finish = (action: () => void) => {
        if (settled) return;
        settled = true;
        setCheckoutHandlers({});
        action();
      };

      setCheckoutHandlers({
        onCompleted: () => {
          onMessage("Payment received — confirming your plan…");
          void (async () => {
            for (let attempt = 0; attempt < 20; attempt += 1) {
              await new Promise<void>((wait) => window.setTimeout(wait, 1500));
              try {
                // Recall the current-plan API so the success screen shows
                // data from the database, not from checkout assumptions.
                const { subscription } = await apiFetch<{
                  subscription: CurrentSubscription | null;
                }>("/api/v1/subscriptions/current");
                if (subscription) {
                  finish(() => resolve(subscription));
                  return;
                }
              } catch {
                // Transient errors are not failed payments — keep polling.
              }
            }
            finish(() =>
              reject(
                new Error(
                  "Payment received. We're still confirming — please refresh shortly.",
                ),
              ),
            );
          })();
        },
        onClosed: () =>
          finish(() => reject(new Error("Checkout was closed before payment."))),
        onError: (message) => finish(() => reject(new Error(message))),
      });

      onMessage("Complete your payment in the checkout window…");
      paddle.Checkout.open({
        transactionId,
        settings: { variant: "one-page" },
      });
    });
  })();
}
