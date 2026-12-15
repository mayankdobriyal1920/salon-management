import { Suspense } from "react";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

// Catch-all navigation placeholder. Real screens added later take precedence
// over this route automatically because static segments win over catch-all.
export default function PlaceholderRoute() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted">Loading…</div>}>
      <PlaceholderPage />
    </Suspense>
  );
}
