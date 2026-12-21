import { SubscriptionPlansPage } from "@/components/subscription/subscription-plans-page";

// Plan chooser shown after onboarding; the AppShell keeps every other app
// route closed until the salon has an active subscription.
export default function SubscriptionRoute() {
  return <SubscriptionPlansPage />;
}