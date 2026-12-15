import type { Metadata } from "next";
import { SalonSetupPage } from "@/components/onboarding/salon-setup-page";

export const metadata: Metadata = {
  title: "Set up your salon | SalonDesk",
  description: "Create your salon on SalonDesk.",
};

export default function OnboardingRoute() {
  return <SalonSetupPage />;
}
