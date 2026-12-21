// Shape returned by GET /api/v1/subscriptions/plans.
export type Plan = {
  id: string;
  code: string;
  name: string;
  price: number;
  currency: string;
  billingCycle: string;
  durationMonths: number;
  features: Record<string, boolean>;
};

// Display order for feature gates; the API sends camelCase keys.
export const FEATURE_LABELS: ReadonlyArray<readonly [string, string]> = [
  ["dashboard", "Dashboard"],
  ["appointments", "Appointments"],
  ["customers", "Customer Management"],
  ["services", "Services"],
  ["staff", "Staff Management"],
  ["billing", "Billing & POS"],
  ["inventory", "Inventory"],
  ["reportsAnalytics", "Reports & Analytics"],
  ["marketingDashboard", "Marketing Dashboard"],
];

// Shape returned by GET /api/v1/subscriptions/current.
export type CurrentSubscription = {
  id: string;
  status: string;
  startsAt: string;
  expiresAt: string;
  daysRemaining: number;
  autoRenew: boolean;
  amountPaid: number | null;
  plan: {
    id: string;
    code: string;
    name: string;
    price: number;
    currency: string;
    billingCycle: string;
    durationMonths: number;
    features: Record<string, boolean>;
  };
};

export function formatValidUntil(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
