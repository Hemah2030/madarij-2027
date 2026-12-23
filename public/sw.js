/* يعمل دون اتصال: ملفات التطبيق تُخزَّن عند التثبيت، والخطوط عند أول استخدام */
const V = 'madarij-__HASH__', F = 'madarij-fonts', FILES = __FILES__;
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('madarij-') && x !== V && x !== F).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) { e.respondWith(caches.open(F).then(async c => { const hit = await c.match(e.request); if (hit) return hit; const r = await fetch(e.request); if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; })); return; }
  if (u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).then(r => { if (r.ok && u.pathname === '/') { const k = r.clone(); caches.open(V).then(c => c.put('/', k)); } return r; }).catch(() => caches.match('/'))); return; }
  e.respondWith(caches.match(e.request).then(h => h || fetch(e.request)));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(c => (c[0] ? c[0].focus() : self.clients.openWindow('/')))); });
