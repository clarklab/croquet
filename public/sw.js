// Offline support: network-first for everything same-origin, falling back to the cache.
const CACHE = 'tipcl-v1';
const CORE = ['/', '/index.html', '/css/style.css', '/vendor/three.module.min.js',
  '/js/main.js', '/js/ui.js', '/js/game.js', '/js/world.js', '/js/models.js', '/js/textures.js', '/js/ps1.js',
  '/js/physics.js', '/js/match.js', '/js/ai.js', '/js/data.js', '/js/audio.js', '/js/fx.js',
  '/fonts/russo-one-latin-400-normal.woff2', '/fonts/vt323-latin-400-normal.woff2', '/img/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('/index.html')))
  );
});
