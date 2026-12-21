// Client-side bundles store (Zustand).
//
// The salon's service bundles are fetched from GET /api/v1/bundles on page
// load and kept here so the bundles page shares one source of truth. Each
// bundle carries its included services; the individual total, savings and
// duration are derived from those rows in the UI.
import { create } from "zustand";
import { apiFetch } from "@/lib/auth-client";

/** One service included in a bundle, as returned by the API. */
export type BundleService = {
  id: string;
  name: string;
  price: number;
  durationMinutes: number;
};

/** One bundle row as returned by the API. */
export type ApiBundle = {
  id: string;
  name: string;
  price: number;
  description: string | null;
  isActive: boolean;
  imageUrl: string | null;
  services: BundleService[];
};

/** Sum of the included services' individual prices. */
export function bundleTotal(bundle: Pick<ApiBundle, "services">): number {
  return bundle.services.reduce((sum, service) => sum + service.price, 0);
}

/** Total duration of the included services, in minutes. */
export function bundleDuration(bundle: Pick<ApiBundle, "services">): number {
  return bundle.services.reduce((sum, service) => sum + service.durationMinutes, 0);
}

type BundlesStatus = "idle" | "loading" | "ready" | "error";

type BundlesState = {
  bundles: ApiBundle[];
  status: BundlesStatus;
  error: string | null;
  /** Fetch the catalog. The first load shows a loader; refreshes with an
   *  existing list keep it visible instead of flashing. */
  fetchBundles: () => Promise<void>;
  /** Merge a freshly created bundle into the catalog. */
  addBundle: (bundle: ApiBundle) => void;
  /** Replace a bundle in the catalog after a successful edit. */
  updateBundle: (bundle: ApiBundle) => void;
  /** Drop a deleted bundle from the catalog. */
  removeBundle: (id: string) => void;
};

export const useBundlesStore = create<BundlesState>()((set, get) => ({
  bundles: [],
  status: "idle",
  error: null,
  fetchBundles: async () => {
    const { status, bundles } = get();
    // Only a genuinely empty first load blocks the UI with a loader.
    if (status !== "loading" && bundles.length === 0) {
      set({ status: "loading", error: null });
    }
    try {
      const data = await apiFetch<{ bundles: ApiBundle[] }>("/api/v1/bundles");
      set({ bundles: data.bundles, status: "ready", error: null });
    } catch (err) {
      set((state) => ({
        // Keep showing a previously loaded list; surface the error only
        // when there is nothing to show.
        status: state.bundles.length ? "ready" : "error",
        error:
          err instanceof Error && err.message
            ? err.message
            : "Could not load bundles.",
      }));
    }
  },
  addBundle: (bundle) => set((state) => ({ bundles: [...state.bundles, bundle] })),
  updateBundle: (bundle) =>
    set((state) => ({
      bundles: state.bundles.map((item) =>
        item.id === bundle.id ? bundle : item,
      ),
    })),
  removeBundle: (id) =>
    set((state) => ({
      bundles: state.bundles.filter((bundle) => bundle.id !== id),
    })),
}));