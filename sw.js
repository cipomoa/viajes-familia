// Guarda la página en el teléfono para abrirla sin señal. Nunca guarda respuestas de la planilla.
// Al cambiar cualquier archivo, subir VERSION: así el teléfono cambia todos juntos y nunca mezcla dos versiones.
const VERSION = 'viajes-15';
const ARCHIVOS = ['./', 'index.html', 'config.js', 'app.js', 'diario.js', 'animales.js', 'outfit.woff2', 'manifest.webmanifest', 'icono-180.png'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('viajes-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(r.mode === 'navigate' ? 'index.html' : r, { ignoreSearch: true })).then(g => g || fetch(r)));
});
