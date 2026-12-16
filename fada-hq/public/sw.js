// Fada HQ service worker: notifications + a small offline shell.
const SHELL = 'fada-hq-v2';
const ASSETS = ['/', '/app.css', '/app.js', '/office.js', '/vendor/three.min.js', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/logo.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// app shell: network first, cache as fallback. API and files: always network.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/files/') || url.pathname.startsWith('/pub/') || url.pathname.startsWith('/webhooks/')) return;
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok && ASSETS.includes(url.pathname)) { const copy = r.clone(); caches.open(SHELL).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('/')))
  );
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'فضة', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'فضة', {
    body: d.body || '', tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || '/' },
    icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', dir: 'rtl', lang: 'ar',
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || '/', location.origin).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === location.origin) { await w.focus(); w.postMessage({ type: 'navigate', url: target }); return; }
    }
    await self.clients.openWindow(target);
  })());
});
