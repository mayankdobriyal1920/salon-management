export type OfferType =
  | "Discount"
  | "Combo"
  | "Seasonal"
  | "Festive"
  | "New Customer"
  | "Loyalty";

/** Calendar-derived label shown in the UI (the API also stores active/draft). */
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
}

/** One row of the offers table in the dashboard. */
export interface OfferDashboardItem {
  id: string;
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

/** One offer as returned by GET/POST/PATCH /api/v1/offers. */
export interface ApiOffer {
  id: string;
  code: string;
  name: string;
  description: string | null;
  offerType: OfferType;
  serviceCategory: string;
  benefitType: OfferBenefitType;
  benefitValue: number;
  /** Human label derived by the API, e.g. "25% OFF". */
  offerValue: string;
  applyToAllServices: boolean;
  /** YYYY-MM-DD */
  startDate: string;
  /** YYYY-MM-DD */
  endDate: string;
  /** null = no limit. */
  redemptionLimit: number | null;
  perCustomerLimit: number;
  audience: OfferAudience;
  showOnlineBooking: boolean;
  showPosBilling: boolean;
  scheduleForLater: boolean;
  /** Stored state. */
  status: "active" | "draft";
  /** Calendar-derived label shown in the UI. */
  displayStatus: OfferStatus;
  featured: boolean;
  redemptions: number;
  revenue: number;
  imageUrl: string | null;
  createdAt: string;
}

/** Values handed to the save handler by the create/edit offer modal. */
export interface OfferFormValues {
  kind: "offer";
  name: string;
  description: string;
  category: string;
  offerStartDate: string;
  offerEndDate: string;
  offerValue: string;
  offerDetails: OfferDetails;
  /** New photo file — uploaded to the API (stored in Cloudflare R2). */
  imageFile?: File;
  /** True when an existing photo was removed and no new file was chosen. */
  removeImage?: boolean;
}