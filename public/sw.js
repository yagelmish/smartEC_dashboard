/* SmartEC service worker — hand-written, no build step.
 * Goals: fast PWA startup, no "stuck" white screen on slow/flaky networks.
 *
 * Strategies:
 *  - /_next/static/*, /icons/*, fonts  -> cache-first (files are content-hashed / immutable)
 *  - page navigations                   -> network-first with a short timeout,
 *                                          fallback to last cached copy, then /offline.html
 *  - /api/*, RSC payloads, non-GET      -> never touched (always network; React Query handles data)
 */
const VERSION = "v1";
const STATIC_CACHE = `smartec-static-${VERSION}`;
const PAGES_CACHE = `smartec-pages-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const NAV_TIMEOUT_MS = 3500;
const MAX_STATIC_ENTRIES = 200;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        cache.addAll([OFFLINE_URL, "/icons/icon-192.png", "/icons/icon.svg", "/manifest.webmanifest"])
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, PAGES_CACHE]);
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("smartec-") && !keep.has(k)).map((k) => caches.delete(k))
      );
      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.enable();
      }
      await self.clients.claim();
    })()
  );
});

// Sign-out (or any client) can ask us to drop cached pages that may contain user data.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "CLEAR_USER_CACHE") {
    event.waitUntil(caches.delete(PAGES_CACHE));
  }
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    /\.(?:woff2?|ttf|otf)$/.test(url.pathname)
  );
}

async function trimCache(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) {
    await cache.delete(keys[i]);
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    cache.put(request, response.clone()).then(() => trimCache(STATIC_CACHE, MAX_STATIC_ENTRIES));
  }
  return response;
}

async function networkFirstNavigation(event) {
  const { request } = event;
  const cache = await caches.open(PAGES_CACHE);

  const network = (async () => {
    const preloaded = await event.preloadResponse;
    const response = preloaded || (await fetch(request));
    // Cache only real, same-origin 200 pages (not redirects to /login, not errors).
    if (response.ok && response.type === "basic" && !response.redirected) {
      cache.put(request, response.clone());
    }
    return response;
  })();

  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NAV_TIMEOUT_MS));

  try {
    const fast = await Promise.race([network, timeout]);
    if (fast) return fast;
    // Network is slow: show the last cached copy right away (if any); the network
    // request keeps running and refreshes the cache for next time.
    const cached = await cache.match(request);
    if (cached) {
      event.waitUntil(network.catch(() => {}));
      return cached;
    }
    return await network;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    const offline = await caches.match(OFFLINE_URL);
    return offline || Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;
  // Next.js RSC / prefetch payloads must stay in sync with the server build.
  if (request.headers.get("RSC") || url.searchParams.has("_rsc")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(event));
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
  }
});
