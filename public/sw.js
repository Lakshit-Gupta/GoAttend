// Hand-rolled service worker. No Workbox (saves bundle size).
// Strategy:
//  - cache-first for /_next/static/, /icons/, and /manifest.json
//  - network-first for HTML navigations (Clerk session must stay fresh)
//  - bypass for /api/, cross-origin, and Next dev HMR
const VERSION = 'v1';
const STATIC_CACHE = `attend-static-${VERSION}`;

// Install: precache the app shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll([
      '/',
      '/manifest.json',
      '/icons/icon-192.png',
      '/icons/icon-512.png',
    ]))
  );
  self.skipWaiting();
});

// Activate: clean old caches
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

  // Static assets (Next.js generated): cache-first
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.json'
  ) {
    event.respondWith(
      caches.match(event.request).then((hit) =>
        hit ||
        fetch(event.request).then((res) => {
          const copy = res.clone();
          caches.open(STATIC_CACHE).then((cache) => cache.put(event.request, copy));
          return res;
        })
      )
    );
    return;
  }

  // HTML: network-first (Clerk session must be checked), fall back to cache
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.match(event.request).then((hit) => hit || caches.match('/'))
      )
    );
    return;
  }
});
