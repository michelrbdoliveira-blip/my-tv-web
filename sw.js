/* MY TV web — guarda só a casca do app para abrir da tela inicial.
   Nunca guarda login, listas, capas da fonte nem vídeo.
   Código (html/js/css) é rede-primeiro: versão nova entra na hora e
   ele não fica preso na casca antiga do cache. */
const CACHE = 'my-tv-web-v6';
const SHELL = [
  '.', 'index.html', 'styles.css?v=6', 'app.js?v=6', 'manifest.webmanifest?v=6', 'version.json',
  'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  'assets/abertura.mp4',
  'assets/icons/icone-tv.png', 'assets/icons/icone-filmes.png',
  'assets/icons/icone-series.png',
  'assets/fonts/Nunito-Regular.ttf', 'assets/fonts/Nunito-SemiBold.ttf',
  'assets/fonts/Nunito-Bold.ttf'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(
    ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const isCode = e.request.mode === 'navigate' ||
    /\.(html|js|css|json)$/.test(url.pathname);
  if (isCode) {
    e.respondWith(
      fetch(e.request, { cache: 'no-store' }).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      }).catch(() => caches.match(e.request, { ignoreSearch: true }))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => {
      const net = fetch(e.request).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
