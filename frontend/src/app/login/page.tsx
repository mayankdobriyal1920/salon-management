import type { Metadata } from "next";
import { LoginRedirect } from "@/components/auth/login-redirect";
import { LoginPage } from "@/components/auth/login-page";

export const metadata: Metadata = {
  title: "Log in to SalonStudio",
  description: "Log in to your SalonStudio salon management account to manage appointments, billing, customers and staff.",
  alternates: { canonical: "/login" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
};

export default function LoginRoute() {
  return <LoginRedirect><LoginPage /></LoginRedirect>;
}
