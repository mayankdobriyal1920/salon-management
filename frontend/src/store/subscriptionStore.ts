// Client-side subscription store (Zustand, not persisted).
//
// The active plan is always fetched fresh from the API — a stale cached plan
// could gate the app on an expired subscription. `status` drives the app
// shell's access gate: content renders only once status is "ready".
import { create } from "zustand";
import { apiFetch } from "@/lib/auth-client";
import type { CurrentSubscription } from "@/lib/subscriptions";

export type SubscriptionStatus =
  | "idle" // never fetched in this page load
  | "loading" // fetch in flight
  | "ready" // active subscription confirmed
  | "missing" // API says no active plan
  | "error"; // network/server failure (fail closed)

type SubscriptionState = {
  subscription: CurrentSubscription | null;
  status: SubscriptionStatus;
  /** Fetch GET /subscriptions/current; resolves to the plan or null. */
  fetchCurrent: () => Promise<CurrentSubscription | null>;
  reset: () => void;
};

export const useSubscriptionStore = create<SubscriptionState>()((set) => ({
  subscription: null,
  status: "idle",
  fetchCurrent: async () => {
    // Only the first fetch of a page load shows the gate loader; later
    // refreshes (e.g. navigating between pages) keep the current status so
    // the app shell never flashes "Checking your plan…".
    set((state) => (state.status === "idle" ? { status: "loading" } : {}));
    try {
      const data = await apiFetch<{
        subscription: CurrentSubscription | null;
      }>("/api/v1/subscriptions/current");
      if (data.subscription) {
        set({ subscription: data.subscription, status: "ready" });
        return data.subscription;
      }
      set({ subscription: null, status: "missing" });
      return null;
    } catch (err) {
      set({ status: "error" });
      throw err;
    }
  },
  reset: () => set({ subscription: null, status: "idle" }),
}));