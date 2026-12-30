"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getAuthToken } from "@/store/authStore";

export function LoginRedirect({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const token = getAuthToken();

  useEffect(() => {
    if (token) {
      router.replace("/dashboard");
    }
  }, [router, token]);

  if (token) return null;

  return <>{children}</>;
}
