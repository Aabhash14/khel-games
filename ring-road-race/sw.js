// Offline support, network first: online players always get the newest version,
// and the last saved copy is used only when there is no connection.
const CACHE = 'ring-road-race-v18';
const ASSETS = ['./', './index.html', './style.css?v=18', './icon.svg', './manifest.webmanifest',
  './js/vendor/three.min.js', './js/data.js?v=18', './js/kit.js?v=18', './js/ao.js?v=18', './js/surface.js?v=18', './js/shadow.js?v=18', './js/grade.js?v=18', './js/sky.js?v=18', './js/water.js?v=18', './js/audio.js?v=18', './js/world.js?v=18',
  './js/cars.js?v=18', './js/dust.js?v=18', './js/fog.js?v=18', './js/race.js?v=18', './js/main.js?v=18', './fonts/anton-400-latin.woff2',
  './fonts/mukta-500-latin.woff2', './fonts/mukta-500-devanagari.woff2', './fonts/mukta-800-latin.woff2', './fonts/mukta-800-devanagari.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ring-road-race-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request.url, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('./')))
  );
});
