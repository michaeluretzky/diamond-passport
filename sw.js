/* Diamond Passport service worker: app shell offline, fresh data first. */
const CACHE = 'dp-v6';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'data/teams.js', 'data/snapshot.js', 'manifest.webmanifest', 'icons/apple-touch-icon.png', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) {
    // Network first so new data and code show up; cache as offline fallback.
    const key = u.origin + u.pathname; // one cache entry per file, ignoring ?t= cache-busters
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(key, c)); } return r; }).catch(() => caches.match(key).then(r => r || caches.match('index.html'))));
  } else if (/mlbstatic\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/.test(u.host)) {
    // Logos, headshots and fonts: cache first.
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return res; })));
  }
});
