// Guarda la página en el teléfono para abrirla sin señal. Nunca guarda respuestas de la planilla.
const VERSION = 'viajes-prueba-1';
const ARCHIVOS = ['./', 'index.html', 'config.js', 'app.js', 'manifest.webmanifest', 'icono-180.png'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('viajes-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  const guardado = () => caches.open(VERSION).then(c => c.match(r.mode === 'navigate' ? 'index.html' : r, { ignoreSearch: true }));
  // Con señal, lo último. Sin señal, o si tarda más de 4 segundos, lo guardado.
  e.respondWith(new Promise((bien, mal) => {
    const t = setTimeout(() => guardado().then(g => g && bien(g)), 4000);
    fetch(r).then(x => { clearTimeout(t); if (x.ok) { const c2 = x.clone(); caches.open(VERSION).then(c => c.put(r.mode === 'navigate' ? 'index.html' : r, c2)); } bien(x); },
      () => { clearTimeout(t); guardado().then(g => g ? bien(g) : mal(new Error('sin señal'))); });
  }));
});
