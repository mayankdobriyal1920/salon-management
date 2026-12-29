import { Suspense } from "react";
import { PlaceholderPage } from "@/components/layout/placeholder-page";
import { SkeletonLoader } from "@/components/ui/skeleton";

// Catch-all navigation placeholder. Real screens added later take precedence
// over this route automatically because static segments win over catch-all.
export default function PlaceholderRoute() {
  return (
    <Suspense fallback={<SkeletonLoader variant="page" label="Loading page" />}>
      <PlaceholderPage />
    </Suspense>
  );
}
