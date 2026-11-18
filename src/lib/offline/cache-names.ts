/**
 * Cache Storage names shared by the service worker and the app (Downloads screen).
 *  - The catalog changes with every content build: network first, cache as fallback.
 *  - Chapter packs are requested with `?v=<catalog version>`, so a URL's content never changes:
 *    cache first, kept until the learner deletes the download or a newer version replaces it.
 */
export const CATALOG_CACHE = "content-catalog";
export const PACK_CACHE = "content-packs";
