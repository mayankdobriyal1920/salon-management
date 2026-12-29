import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "/" is a public, crawlable marketing landing page; "/dashboard" is the app home.
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
