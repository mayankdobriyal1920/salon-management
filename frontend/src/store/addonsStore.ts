// Client-side add-ons store (Zustand).
//
// The salon's add-on catalog is fetched from GET /api/v1/addons on page
// load and kept here so the add-ons page shares one source of truth.
// Created/updated/deleted add-ons are merged back into the store so the
// table updates without a full refetch.
import { create } from "zustand";
import { apiFetch } from "@/lib/auth-client";

/** Add-on categories offered by the form; the page rail filters on these. */
export const ADDON_CATEGORIES = ["Hair", "Skin", "Nail", "Spa"] as const;

/** One add-on row as returned by the API. */
export type ApiAddon = {
  id: string;
  name: string;
  category: string;
  price: number;
  durationMinutes: number;
  description: string | null;
  isActive: boolean;
  imageUrl: string | null;
};

type AddonsStatus = "idle" | "loading" | "ready" | "error";

type AddonsState = {
  addons: ApiAddon[];
  status: AddonsStatus;
  error: string | null;
  /** Fetch the catalog. The first load shows a loader; refreshes with an
   *  existing list keep it visible instead of flashing. */
  fetchAddons: () => Promise<void>;
  /** Merge a freshly created add-on into the catalog. */
  addAddon: (addon: ApiAddon) => void;
  /** Replace an add-on in the catalog after a successful edit. */
  updateAddon: (addon: ApiAddon) => void;
  /** Drop a deleted add-on from the catalog. */
  removeAddon: (id: string) => void;
};

export const useAddonsStore = create<AddonsState>()((set, get) => ({
  addons: [],
  status: "idle",
  error: null,
  fetchAddons: async () => {
    const { status, addons } = get();
    // Only a genuinely empty first load blocks the UI with a loader.
    if (status !== "loading" && addons.length === 0) {
      set({ status: "loading", error: null });
    }
    try {
      const data = await apiFetch<{ addons: ApiAddon[] }>("/api/v1/addons");
      set({ addons: data.addons, status: "ready", error: null });
    } catch (err) {
      set((state) => ({
        // Keep showing a previously loaded list; surface the error only
        // when there is nothing to show.
        status: state.addons.length ? "ready" : "error",
        error:
          err instanceof Error && err.message
            ? err.message
            : "Could not load add-ons.",
      }));
    }
  },
  addAddon: (addon) => set((state) => ({ addons: [...state.addons, addon] })),
  updateAddon: (addon) =>
    set((state) => ({
      addons: state.addons.map((item) =>
        item.id === addon.id ? addon : item,
      ),
    })),
  removeAddon: (id) =>
    set((state) => ({
      addons: state.addons.filter((addon) => addon.id !== id),
    })),
}));