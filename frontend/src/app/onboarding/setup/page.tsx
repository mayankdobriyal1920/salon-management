import type { Metadata } from "next";
import { OnboardingStep1Page } from "@/components/onboarding/onboarding-step1-page";

export const metadata: Metadata = {
  title: "Set up your salon | SalonStudio",
  description: "Create your salon on SalonStudio.",
};

export default function OnboardingSetupRoute() {
  return <OnboardingStep1Page />;
}
