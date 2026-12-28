// Çevrimdışı çalışma. Önce ağ, olmazsa önbellek: yeni sürüm beklemeden gelir, internetsiz de açılır.
// Dosya eklenince ASSETS listesine yaz ve VERSION'ı artır.

const VERSION = 'yilan-v5';
const NETWORK_WAIT = 3000; // ms; zayıf bağlantıda önbelleğe geç
const ASSETS = [
  './',
  './css/style.css',
  './js/app.js',
  './js/feedback.js',
  './js/game.js',
  './js/lcd.js',
  './js/renderer.js',
  './js/store.js',
  './manifest.webmanifest',
  './icon.svg',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // Aynı adreste başka projeler de olabilir; yalnızca bu oyunun eski önbelleklerini sil.
      .then((keys) => keys.filter((key) => /^(yilan|nokia-3310-snake)-/.test(key) && key !== VERSION))
      .then((old) => Promise.all(old.map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function fromNetwork(request, cache) {
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

async function respond(request) {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
  const network = fromNetwork(request, cache);
  if (!cached) return network;
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_WAIT, cached));
  return Promise.race([network.catch(() => cached), timeout]);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method === 'GET' && new URL(request.url).origin === self.location.origin) {
    event.respondWith(respond(request));
  }
});
