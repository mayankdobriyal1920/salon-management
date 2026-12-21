"use client";

import {
  CheckoutEventNames,
  initializePaddle,
  type Paddle,
  type PaddleEventData,
} from "@paddle/paddle-js";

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
