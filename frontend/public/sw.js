/* Match Made service worker — NFR-04 offline resilience.
 * - App shell: cache-first (tiny, versioned).
 * - Saved items + matches API: network-first, fall back to cache so saved
 *   opportunities and closing dates stay viewable offline.
 * - Never caches documents, auth or admin calls.
 */
const SHELL = 'mm-shell-v2';
const DATA = 'mm-data-v1';
const CACHEABLE_API = [/\/me\/saved/, /\/me\/matches/, /\/opportunities\/[^/]+$/];
const NEVER = [/\/auth\//, /\/me\/documents/, /\/admin\//, /\/me\/export/];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg'])));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => ![SHELL, DATA].includes(k)).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (NEVER.some((r) => r.test(url.pathname))) return;

  if (CACHEABLE_API.some((r) => r.test(url.pathname))) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(DATA).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok && /\.(js|css|svg|webmanifest)$/.test(url.pathname)) {
              const copy = res.clone();
              caches.open(SHELL).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
  }
});
