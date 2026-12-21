// Global confirm-dialog state (Zustand, not persisted).
//
// Mount <ConfirmDialog /> once in the root layout, then call
//   const confirmed = await confirm({ title, message, ... })
// from any client component. No native window.confirm needed.
import { create } from "zustand";

export type ConfirmTone = "danger" | "primary";

export type ConfirmOptions = {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
};

export type ConfirmRequest = ConfirmOptions & {
  id: number;
  resolve: (confirmed: boolean) => void;
};

type ConfirmState = {
  request: ConfirmRequest | null;
  /** Opens the dialog; resolves true (confirm) or false (cancel/dismiss). */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** Used by the dialog component to close with a result. */
  close: (confirmed: boolean) => void;
};

let nextId = 0;

export const useConfirmStore = create<ConfirmState>()((set, get) => ({
  request: null,
  confirm: (options) =>
    new Promise((resolve) => {
      // If a dialog is already open, dismiss it before replacing it.
      get().request?.resolve(false);
      set({
        request: {
          id: ++nextId,
          title: "Are you sure?",
          confirmLabel: "Confirm",
          cancelLabel: "Cancel",
          tone: "primary",
          ...options,
          resolve,
        },
      });
    }),
  close: (confirmed) => {
    const request = get().request;
    if (!request) return;
    set({ request: null });
    request.resolve(confirmed);
  },
}));

/** Non-reactive helper for code outside components. */
export function confirm(options: ConfirmOptions): Promise<boolean> {
  return useConfirmStore.getState().confirm(options);
}