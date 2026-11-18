import type { NextConfig } from "next";
import { withSerwist } from "@serwist/turbopack";

const dev = process.env.NODE_ENV !== "production";

/**
 * Content-Security-Policy (Phase 7). The browser only talks to this origin and the Supabase
 * project (REST, auth, realtime). Pages are static and prerendered, so Next's inline bootstrap
 * scripts can't carry a per-request nonce: `'unsafe-inline'` stays for scripts, and every other
 * directive is locked down (no third-party scripts, frames, plugins or form targets).
 */
function contentSecurityPolicy() {
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseOrigin = supabase ? new URL(supabase).origin : "";
  const supabaseWs = supabaseOrigin.replace(/^http/, "ws");
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:"],
    "font-src": ["'self'", "data:"],
    "media-src": ["'self'", "blob:"],
    "connect-src": ["'self'", supabaseOrigin, supabaseWs, ...(dev ? ["ws:"] : [])].filter(Boolean),
    "worker-src": ["'self'"],
    "manifest-src": ["'self'"],
    "frame-src": ["'none'"],
    "frame-ancestors": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
  };
  // No upgrade-insecure-requests: production is HTTPS-only already (HSTS below), and it would
  // break `next start` on http://localhost used by the E2E suite.
  return Object.entries(directives)
    .map(([k, v]) => `${k} ${v.join(" ")}`)
    .join("; ");
}

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy() },
  ...(dev
    ? []
    : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
];

const nextConfig: NextConfig = {
  // Pages are static app-shell routes; user state lives on the device (IndexedDB) and in the
  // Supabase client. cacheComponents stays off: it adds nothing here and conflicts with the
  // route-segment config that the Serwist service-worker route exports (ADR-0013).
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/serwist/:path*",
        headers: [
          { key: "Cache-Control", value: "no-cache" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default withSerwist(nextConfig);
