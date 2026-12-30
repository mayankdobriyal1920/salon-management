"use client";

import type { Metadata } from "next";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getAuthToken } from "@/store/authStore";
import { LoginPage } from "@/components/auth/login-page";

export const metadata: Metadata = {
  title: "Log in to SalonDesk",
  description: "Log in to your SalonDesk salon management account to manage appointments, billing, customers and staff.",
  alternates: { canonical: "/login" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
};

export default function LoginRoute() {
  const router = useRouter();
  const token = getAuthToken();

  useEffect(() => {
    if (token) {
      router.replace("/dashboard");
    }
  }, [router, token]);

  if (token) return null;

  return <LoginPage />;
}
