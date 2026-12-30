import type { Metadata } from "next";
import { SalonSetupPage } from "@/components/onboarding/salon-setup-page";

export const metadata: Metadata = {
  title: "Set up your salon | SalonStudio",
  description: "Create your salon on SalonStudio.",
};

export default function OnboardingRoute() {
  return <SalonSetupPage />;
}
