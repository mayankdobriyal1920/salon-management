import type { Metadata } from "next";
import { SignupPage } from "@/components/auth/signup-page";

export const metadata: Metadata = {
  title: "Create Your Salon Account — Free 1-Month Trial",
  description: "Sign up for SalonStudio and try every salon management feature free for 1 month. No credit card required.",
  alternates: { canonical: "/signup" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
};

export default function SignupRoute() {
  return <SignupPage />;
}
