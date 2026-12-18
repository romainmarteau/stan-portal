// Stan app — service worker (v1, Dec 18, 2026)
// Keeps the app's own files (this site) on the phone so it opens instantly and shows a message when offline.
// Portal pages and saves always go to n8n live — never cached.
const CACHE = 'stan-app-v1';
const FILES = ['./', 'index.html', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;   // n8n: straight to the network
  // the app's files: network first (so updates arrive), the saved copy when offline
  const key = u.pathname.endsWith('/') ? './' : u.pathname.split('/').pop();
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match(key, { ignoreSearch: true }) || caches.match('./'))));
});
