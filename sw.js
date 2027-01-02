// Network first, cache as fallback: updates reach phones when online, the app still opens offline.
const CACHE = 'sfira-v55';
const FILES = ['./', './index.html', './config.js', './guides.js', './guide-pics.js', './officers.js', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './heebo-hebrew.woff2', './heebo-latin.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return; // never touch the sync POST
  if (new URL(req.url).pathname.includes('/films/')) return; // too big to keep or to hurry, and a player asks for parts of it
  // Weak reception: use the saved copy unless the whole file arrives within 4 s. A download can also stop after it started.
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 4000);
  e.respondWith(
    fetch(req.url, {signal: ctl.signal, cache: 'no-cache'}).then(async res => {
      if (!res.ok) throw new Error('bad response');
      const copy = res.clone();
      await res.clone().blob();
      clearTimeout(timer);
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req, {ignoreSearch: true}).then(r => r || caches.match('./index.html'))
      .then(r => r || fetch(req))) // nothing saved: a slow download is better than none
  );
});
