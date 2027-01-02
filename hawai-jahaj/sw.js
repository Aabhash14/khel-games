// Offline support, network first: online players always get the newest version,
// and the last saved copy is used only when there is no connection.
const TILES = 'hawai-jahaj-map-2'; // map tiles never change: once fetched they are served from here
const MAXT = 1600;                  // files, about 65 MB: one mission needs 400 to 700, all five together 1430
const CACHE = 'hawai-jahaj-v3';
const ASSETS = ['./', './index.html', './style.css?v=3', './icon.svg', './manifest.webmanifest',
  './js/vendor/three.min.js', './js/i18n.js?v=3', './js/audio.js?v=3',
  './js/nepal.js?v=3', './js/render.js?v=3', './js/terrain.js?v=3', './js/tile-worker.js?v=3', './js/plane.js?v=3', './js/world.js?v=3',
  './data/base-h.webp?v=2', './data/base-s.webp?v=2', './data/tiles.json?v=2', './data/airports.json?v=2', './js/game.js?v=3', './js/main.js?v=3',
  './fonts/mukta-500-latin.woff2', './fonts/mukta-500-devanagari.woff2', './fonts/mukta-800-latin.woff2', './fonts/mukta-800-devanagari.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('hawai-jahaj-') && k !== CACHE && k !== TILES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// drop the oldest tiles once in a while; listing the whole cache for every tile would be slow
let puts = 0;
async function trim(c) {
  if (++puts % 40) return;
  const k = await c.keys();
  await Promise.all(k.slice(0, Math.max(0, k.length - MAXT)).map((q) => c.delete(q)));
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (/\/data\/(h|s|b)\//.test(e.request.url)) {
    e.respondWith(caches.open(TILES).then(async (c) => {
      const hit = await c.match(e.request); if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) e.waitUntil(c.put(e.request, res.clone()).then(() => trim(c)).catch(() => { /* storage full: play on without saving */ }));
      return res;
    }));
    return;
  }
  e.respondWith(
    fetch(e.request.url, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('./')))
  );
});
