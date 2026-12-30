import type { Metadata } from "next";
import { OnboardingSuccessPage } from "@/components/onboarding/onboarding-success-page";

export const metadata: Metadata = {
  title: "Salon Created Successfully | SalonStudio",
  description: "Your salon has been set up successfully. Start managing your business.",
};

export default function OnboardingSuccessRoute() {
  return <OnboardingSuccessPage />;
}
