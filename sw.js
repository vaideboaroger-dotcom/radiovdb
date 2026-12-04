const CACHE_NAME = 'vdb-pwa-v63';
const OFFLINE_CACHE = 'vdb-offline-v1';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './favicon192.png',
  './favicon512.png',
  './favicon512-maskable.png'  // crie este arquivo
];

// Assets estáticos: cache-first (rápido)
const STATIC_CACHE_FIRST = /\.(?:css|js|png|jpg|jpeg|svg|webp|ico|woff2?)$/i;

// Mídia pesada: network-only (não cachear, exceto se o app pedir)
const NO_CACHE = /(?:raw\.githubusercontent\.com|qrserver\.com|\.mp3|\.m4a|\.opus|\.ogg|\.wav)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.all(
        APP_SHELL.map(url =>
          cache.add(url).catch(err => console.warn('[SW] Falha:', url, err))
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys
        .filter(k => k !== CACHE_NAME && k !== OFFLINE_CACHE && !k.startsWith('vdb-offline'))
        .map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = event.request.url;

  // Mídia pesada / APIs: deixa o navegador lidar (network-only)
  if (NO_CACHE.test(url)) return;

  // HTML: network-first com fallback pro cache
  if (event.request.mode === 'navigate' || /\.html?$/i.test(url)) {
    event.respondWith(
      fetch(event.request)
        .then(res => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(event.request, clone).catch(()=>{}));
          }
          return res;
        })
        .catch(() => caches.match(event.request).then(c => c || caches.match('./index.html')))
    );
    return;
  }

  // Assets estáticos (CSS/JS/PNG etc.): cache-first com revalidate
  if (STATIC_CACHE_FIRST.test(url)) {
    event.respondWith(
      caches.match(event.request).then(cached => {
        const fetchPromise = fetch(event.request).then(res => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(event.request, clone).catch(()=>{}));
          }
          return res;
        }).catch(() => cached);
        return cached || fetchPromise;
      })
    );
    return;
  }

  // JSON e resto: network-first com fallback
  event.respondWith(
    fetch(event.request)
      .then(res => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(event.request, clone).catch(()=>{}));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
