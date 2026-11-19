/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { CacheFirst, NetworkFirst, NetworkOnly, Serwist } from "serwist";
import { CATALOG_CACHE, PACK_CACHE } from "../lib/offline/cache-names";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // Every page is a static shell that reads its query string in the browser (/lesson?c=…,
  // /courses/subject?key=…), so a precached page must match whatever the query is. Without this,
  // only utm_* parameters were ignored and those pages showed the offline fallback.
  precacheOptions: { ignoreURLParametersMatching: [/.*/] },
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // Never cache API calls or Supabase auth/data responses: they're per-user and
    // offline behaviour for them is handled explicitly by the app (sync queue, Phase 5).
    { matcher: ({ url }) => url.pathname.startsWith("/api/"), handler: new NetworkOnly() },
    { matcher: ({ url }) => url.hostname.endsWith(".supabase.co"), handler: new NetworkOnly() },
    // Lesson content (ADR-0016, Phase 5). The catalog: fresh when online, cached when offline.
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname === "/content/catalog.json",
      handler: new NetworkFirst({ cacheName: CATALOG_CACHE, networkTimeoutSeconds: 4 }),
    },
    // Chapter packs carry the catalog version in the URL, so they never go stale: cache first,
    // no expiry. Packs opened while browsing and packs from the Downloads screen share this cache.
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/content/chapters/"),
      handler: new CacheFirst({ cacheName: PACK_CACHE }),
    },
    // Beta packs (AI drafts, labelled): same caching as the approved ones, separate caches.
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname === "/content-beta/catalog.json",
      handler: new NetworkFirst({ cacheName: `${CATALOG_CACHE}-beta`, networkTimeoutSeconds: 4 }),
    },
    {
      matcher: ({ url, sameOrigin }) =>
        sameOrigin && url.pathname.startsWith("/content-beta/chapters/"),
      handler: new CacheFirst({ cacheName: `${PACK_CACHE}-beta` }),
    },
    // Unreviewed preview packs exist only in local development and are never cached.
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/content-preview/"),
      handler: new NetworkOnly(),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: "/~offline",
        matcher({ request }) {
          return request.destination === "document";
        },
      },
    ],
  },
});

serwist.addEventListeners();
