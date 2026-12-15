import type { Metadata } from "next";
import { LoginPage } from "@/components/auth/login-page";

export const metadata: Metadata = {
  title: "Log in | SalonDesk",
  description: "Log in to your SalonDesk account.",
};

export default function LoginRoute() {
  return <LoginPage />;
}
