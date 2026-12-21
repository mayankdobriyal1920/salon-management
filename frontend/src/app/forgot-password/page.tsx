import type { Metadata } from "next";
import { ForgotPasswordPage } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot password | SalonDesk",
  description: "Reset your SalonDesk password with a 6-digit code sent to your email.",
};

export default function ForgotPasswordRoute() {
  return <ForgotPasswordPage />;
}
