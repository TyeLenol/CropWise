/*
 * Lets the app open without a connection, showing the farms and plans kept on the device.
 * Answers from /api are never cached: weather, prices and advice are always fresh or missing.
 * The build fills in the list of files and a version that changes with them (see vite.config.ts).
 */
const VERSION = '__VERSION__';
const FILES = [/* __FILES__ */];
const SHELL = `agronex-shell-${VERSION}`;
const PHOTOS = 'Agronex-photos-v1';
const MAX_PHOTOS = 80;
const PHOTO_PATH = /^\/(crops|photos)\/[^/]+\.webp$/;

// A new version waits until every open tab is closed, so a page never loses the files it was built with.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(cache => cache.addAll(FILES)));
});
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== PHOTOS).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/** Crop and farm photos are kept after they are first seen. */
async function photo(request) {
  const cache = await caches.open(PHOTOS);
  const kept = await cache.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_PHOTOS)).map(k => cache.delete(k)));
  }
  return response;
}

self.addEventListener('fetch', event => {
  const {request} = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    // Only the app opens offline. The landing page is for people who are online.
    if (/^\/app\/?$/.test(url.pathname)) event.respondWith(fetch(request).catch(() => caches.match('/app', {cacheName: SHELL}).then(r => r || Response.error())));
    return;
  }
  if (PHOTO_PATH.test(url.pathname)) event.respondWith(photo(request));
  else if (FILES.includes(url.pathname)) event.respondWith(caches.match(url.pathname, {cacheName: SHELL}).then(kept => kept || fetch(request)));
});
