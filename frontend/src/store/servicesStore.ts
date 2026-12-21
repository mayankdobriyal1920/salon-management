// Client-side services catalog store (Zustand).
//
// The salon's service list is fetched from GET /api/v1/services on page
// load and kept here so the list page (and future pages) share one source
// of truth. Created/deleted services are merged back into the store so the
// table updates without a full refetch.
import { create } from "zustand";
import { apiFetch } from "@/lib/auth-client";

/** Optional per-category prices; categories that are absent use the base
 *  `price`. The API only ever returns the keys that are actually set. */
export type ServiceCategoryPrices = {
  women?: number;
  men?: number;
  child?: number;
};

/** One service row as returned by the API. */
export type ApiService = {
  id: string;
  name: string;
  price: number;
  durationMinutes: number;
  description: string | null;
  isActive: boolean;
  imageUrl: string | null;
  categoryPrices: ServiceCategoryPrices;
};

type ServicesStatus = "idle" | "loading" | "ready" | "error";

type ServicesState = {
  services: ApiService[];
  status: ServicesStatus;
  error: string | null;
  /** Fetch the catalog. The first load shows a loader; refreshes with an
   *  existing list keep it visible instead of flashing. */
  fetchServices: () => Promise<void>;
  /** Merge a freshly created service into the catalog. */
  addService: (service: ApiService) => void;
  /** Replace a service in the catalog after a successful edit. */
  updateService: (service: ApiService) => void;
  /** Drop a deleted service from the catalog. */
  removeService: (id: string) => void;
};

export const useServicesStore = create<ServicesState>()((set, get) => ({
  services: [],
  status: "idle",
  error: null,
  fetchServices: async () => {
    const { status, services } = get();
    // Only a genuinely empty first load blocks the UI with a loader.
    if (status !== "loading" && services.length === 0) {
      set({ status: "loading", error: null });
    }
    try {
      const data = await apiFetch<{ services: ApiService[] }>(
        "/api/v1/services",
      );
      set({ services: data.services, status: "ready", error: null });
    } catch (err) {
      set((state) => ({
        // Keep showing a previously loaded list; surface the error only
        // when there is nothing to show.
        status: state.services.length ? "ready" : "error",
        error:
          err instanceof Error && err.message
            ? err.message
            : "Could not load services.",
      }));
    }
  },
  addService: (service) =>
    set((state) => ({ services: [...state.services, service] })),
  updateService: (service) =>
    set((state) => ({
      services: state.services.map((item) =>
        item.id === service.id ? service : item,
      ),
    })),
  removeService: (id) =>
    set((state) => ({
      services: state.services.filter((service) => service.id !== id),
    })),
}));