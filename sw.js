// Busca a versão mais nova na internet; sem conexão, usa a cópia guardada. Nunca guarda os registros.
const VERSION = 'ciclo-basico-1';
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'questions.js', 'app.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ciclo-basico-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => { try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; } catch (x) { const m = await c.match(e.request, { ignoreSearch: true }); if (m) return m; throw x; } }));
});
