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
