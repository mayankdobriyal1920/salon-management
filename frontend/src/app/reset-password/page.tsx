import type { Metadata } from "next";
import { ResetPasswordPage } from "@/components/auth/reset-password-form";

export const metadata: Metadata = {
  title: "Reset password | SalonStudio",
  description: "Enter your reset code and choose a new password.",
};

export default function ResetPasswordRoute() {
  return <ResetPasswordPage />;
}
