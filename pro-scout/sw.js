// Offline support, network first: online players always get the newest version,
// and the last saved copy is used only when there is no connection.
// Photos and flags come from other sites and are left to the browser cache.
const CACHE = 'pro-scout-v5';
const ASSETS = ['./', './index.html', './style.css', './data.js', './faces.js', './icon.svg', './manifest.webmanifest', './fonts/archivo-latin.woff2', './fonts/archivo-latin-ext.woff2', './fonts/mukta-500-devanagari.woff2', './fonts/mukta-800-devanagari.woff2',
  ...['i18n', 'core', 'photos', 'draw', 'sound', 'questions', 'scoring', 'album', 'daily', 'main'].map((f) => './js/' + f + '.js')];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('pro-scout-') && k !== CACHE).map((k) => caches.delete(k))))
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
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('./')))
  );
});
