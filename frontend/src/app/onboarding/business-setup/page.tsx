import type { Metadata } from "next";
import { BusinessSetupPage } from "@/components/onboarding/business-setup-page";

export const metadata: Metadata = {
  title: "Business Setup | SalonStudio",
  description: "Configure your salon operations, services and preferences.",
};

export default function BusinessSetupRoute() {
  return <BusinessSetupPage />;
}
