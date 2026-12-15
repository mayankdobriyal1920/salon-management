import type { Metadata } from "next";
import { SignupPage } from "@/components/auth/signup-page";

export const metadata: Metadata = {
  title: "Create your account | SalonDesk",
  description: "Get started with SalonDesk and run your salon business digitally.",
};

export default function SignupRoute() {
  return <SignupPage />;
}
