import type { Metadata } from "next";
import { ForgotPasswordPage } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot password | SalonStudio",
  description: "Reset your SalonStudio password with a 6-digit code sent to your email.",
};

export default function ForgotPasswordRoute() {
  return <ForgotPasswordPage />;
}
