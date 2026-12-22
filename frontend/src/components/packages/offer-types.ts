export type OfferType =
  | "Discount"
  | "Combo"
  | "Seasonal"
  | "Festive"
  | "New Customer"
  | "Loyalty";

export type OfferStatus = "Active" | "Scheduled" | "Expired" | "Draft";

export type OfferBenefitType = "percentage" | "flat" | "combo" | "buy-get";
export type OfferAudience = "all" | "new" | "existing";

export interface OfferDetails {
  code: string;
  type: OfferType;
  serviceCategory?: string;
  benefitType: OfferBenefitType;
  benefitValue: number;
  applyToAllServices: boolean;
  redemptionLimit: number | null;
  perCustomerLimit: number;
  audience: OfferAudience;
  showOnlineBooking: boolean;
  showPosBilling: boolean;
  scheduleForLater: boolean;
  imageData?: string;
}

export interface OfferDashboardItem {
  id: number;
  code: string;
  name: string;
  offerType: OfferType;
  offerValue: string;
  startDate: string;
  endDate: string;
  redemptions: number;
  revenue: number;
  status: OfferStatus;
  featured: boolean;
}

export interface OfferFormValues {
  kind: "offer";
  name: string;
  description: string;
  category: string;
  originalPrice: number;
  price: number;
  validityMonths: number;
  servicesCount: number;
  offerStartDate: string;
  offerEndDate: string;
  offerValue: string;
  offerDetails: OfferDetails;
}
