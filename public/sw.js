// Hand-rolled service worker. No Workbox (saves bundle size).
// Strategy:
//  - cache-first for /_next/static/, /icons/, and /manifest.json
//  - network-first for HTML navigations (Clerk session must stay fresh)
//  - bypass for /api/, cross-origin, and Next dev HMR
//
// IMPORTANT: never cache or serve a "redirected" Response for a navigation
// request. Browsers reject cached redirected responses unless the request's
// redirect mode is "manual", which navigation requests never use. Clerk
// middleware redirects "/" → "/sign-in" or "/dashboard" depending on session
// state, so a precached "/" is poison.
const VERSION = 'v3';
const STATIC_CACHE = `attend-static-${VERSION}`;

// Install: precache only assets that never redirect. "/" is intentionally
// excluded — it goes through Clerk middleware which 307s based on session.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll([
      '/manifest.json',
      '/icons/icon-192.png',
      '/icons/icon-512.png',
    ]))
  );
  self.skipWaiting();
});

// Activate: clean old caches (any non-current VERSION)
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== STATIC_CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fetch: cache-first for static, network-first for HTML/API
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Don't intercept Clerk, MS, CAMU, or external origins
  if (url.origin !== self.location.origin) return;

  // Don't intercept API routes — must always be fresh + auth-aware
  if (url.pathname.startsWith('/api/')) return;

  // Don't intercept Next.js HMR / dev assets
  if (url.pathname.startsWith('/_next/webpack-hmr')) return;

  // Static assets (Next.js generated): cache-first.
  // Skip caching any response flagged "redirected" — browsers reject those on
  // replay for non-manual redirect-mode requests.
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.json'
  ) {
    event.respondWith(
      caches.match(event.request).then((hit) =>
        hit ||
        fetch(event.request).then((res) => {
          if (res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
      )
    );
    return;
  }

  // HTML navigations: network-only. No fallback cache — a stale cached
  // navigation response would either be a redirected Response (browser
  // rejects on replay) or pre-Clerk HTML for a different session. Better to
  // show the browser's offline page than to serve poisoned HTML.
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request));
    return;
  }
});
