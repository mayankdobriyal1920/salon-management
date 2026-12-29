import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/features", "/pricing", "/login", "/signup", "/privacy", "/terms", "/llms.txt", "/llms-full.txt"],
        disallow: [
          "/api/",
          "/dashboard",
          "/appointments",
          "/billing",
          "/customers",
          "/expenses",
          "/inventory",
          "/manage-subscription",
          "/onboarding",
          "/packages",
          "/reports",
          "/services",
          "/settings",
          "/staff",
          "/subscription",
          "/forgot-password",
          "/reset-password",
        ],
      },
      // Explicitly welcome major AI crawlers to public pages.
      { userAgent: "GPTBot", allow: ["/", "/features", "/pricing", "/llms.txt", "/llms-full.txt"] },
      { userAgent: "OAI-SearchBot", allow: ["/", "/features", "/pricing", "/llms.txt", "/llms-full.txt"] },
      { userAgent: "ChatGPT-User", allow: ["/", "/features", "/pricing", "/llms.txt", "/llms-full.txt"] },
      { userAgent: "ClaudeBot", allow: ["/", "/features", "/pricing", "/llms.txt", "/llms-full.txt"] },
      { userAgent: "PerplexityBot", allow: ["/", "/features", "/pricing", "/llms.txt", "/llms-full.txt"] },
      { userAgent: "Google-Extended", allow: ["/", "/features", "/pricing", "/llms.txt", "/llms-full.txt"] },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
