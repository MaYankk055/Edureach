import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // cacheComponents stays off: every screen is a static, precacheable shell (ADR-0013).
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
