"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle, X } from "lucide-react";
import { useConfirmStore } from "@/store/confirmStore";
import "../../styles/confirm-dialog.css";

/** Global, reusable confirm popup. Rendered once from the root layout. */
export function ConfirmDialog() {
  const request = useConfirmStore((state) => state.request);
  const close = useConfirmStore((state) => state.close);
  const dialogRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!request) return;
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Cancel gets focus by default so a stray Enter cannot confirm.
    queueMicrotask(() => {
      const buttons = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>("button") ?? []
      );
      (buttons.find((button) => button.dataset.cancel !== undefined) ?? buttons[0])?.focus();
    });

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close(false);
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const buttons = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled])")
      );
      if (!buttons.length) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      restoreFocusRef.current?.focus?.();
    };
    // `request` is a fresh object per confirmation, so this re-runs exactly
    // on open (setup) and on close (cleanup).
  }, [request, close]);

  if (!request) return null;

  return (
    <div
      className="confirm-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close(false);
      }}
    >
      <div
        ref={dialogRef}
        className={`confirm-dialog ${request.tone ?? "primary"}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
      >
        <button
          type="button"
          className="confirm-close"
          aria-label="Close"
          onClick={() => close(false)}
        >
          <X aria-hidden="true" />
        </button>
        <span className="confirm-icon" aria-hidden="true">
          <AlertTriangle />
        </span>
        <h2 id="confirm-title">{request.title ?? "Are you sure?"}</h2>
        <p id="confirm-message">{request.message}</p>
        <div className="confirm-actions">
          <button
            type="button"
            data-cancel=""
            className="confirm-cancel"
            onClick={() => close(false)}
          >
            {request.cancelLabel ?? "Cancel"}
          </button>
          <button
            type="button"
            className="confirm-accept"
            onClick={() => close(true)}
          >
            {request.confirmLabel ?? "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmDialog;
