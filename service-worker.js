// Service worker: maakt de app offline bruikbaar.
// ⚠️ Verhoog CACHE_VERSION bij elke nieuwe versie die je online zet,
//    anders blijven toestellen de oude bestanden gebruiken.

const CACHE_VERSION = 'tuinplanner-v11';

const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './css/library.css',
  './css/plan.css',
  './css/overview.css',
  './css/scene.css',
  './js/main.js',
  './js/model.js',
  './js/storage.js',
  './js/fileio.js',
  './js/history.js',
  './js/editor.js',
  './js/render.js',
  './js/ui.js',
  './js/util.js',
  './js/library.js',
  './js/library-model.js',
  './js/library-data.js',
  './js/catalog-helper.js',
  './js/catalog-plants.js',
  './js/catalog-woody.js',
  './js/catalog-own.js',
  './js/library-view.js',
  './js/illustrations.js',
  './js/plan-ui.js',
  './js/plans-view.js',
  './js/contents-ui.js',
  './js/scene-view.js',
  './js/library-filter.js',
  './icons/icon.svg',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Eerst uit de cache (snel en offline), anders van het net.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(req).catch(() => {
        if (req.mode === 'navigate') return caches.match('./index.html');
        throw new Error('offline');
      });
    })
  );
});
