// Offline support, network first: online players always get the newest version,
// and the last saved copy is used only when there is no connection.
const CACHE = 'futsal-v1';
const ASSETS = ['./', './index.html', './style.css', './icon.svg', './manifest.webmanifest', './js/vendor/three.min.js',
  ...['arena', 'audio', 'ball', 'bench', 'bodies', 'constants', 'court', 'faces', 'figure', 'gfx', 'i18n', 'input', 'main', 'match', 'players', 'portraits', 'rules', 'squads', 'tactics'].map((f) => './js/' + f + '.js'),
  ...['anton-400-latin.woff2', 'mukta-500-latin.woff2', 'mukta-800-latin.woff2', 'mukta-500-devanagari.woff2', 'mukta-800-devanagari.woff2'].map((f) => './fonts/' + f)];
// the players, about 11 MB
const PLAYERS = ['./bodies/bodies.json', './faces/faces.json', ...['shoe.webp', 'skin-asian.webp', 'skin-asian2.webp', 'skin-dark.webp', 'skin-dark2.webp', 'skin-fair.webp', 'skin-fair2.webp'].map((f) => './bodies/' + f),
  ...['a', 'h'].flatMap((t) => [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => ['./bodies/' + t + i + '.bin', './faces/' + t + i + '.bin', './faces/' + t + i + '.webp']))];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([...ASSETS.map((u) => new Request(u, { cache: 'reload' })), ...PLAYERS])));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('futsal-') && k !== CACHE).map((k) => caches.delete(k))))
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
