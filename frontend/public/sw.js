// Service worker: guarda o "casco" do app (HTML e assets estáticos) para abrir sem internet.
// Nunca toca em /api: os dados para leitura offline ficam no IndexedDB, controlados pelo app.
const CACHE = 'compendium-shell-v2';

/** Guarda todos os arquivos do build atual e descarta os de builds antigos. */
async function precache() {
  const res = await fetch('/asset-list.json', { cache: 'no-store' });
  if (!res.ok) return;
  const files = await res.json();
  const cache = await caches.open(CACHE);
  const keep = new Set(files.map((f) => new URL(f, self.location.origin).href));
  for (const req of await cache.keys()) {
    const path = new URL(req.url).pathname;
    if (path.startsWith('/assets/') && !keep.has(req.url)) await cache.delete(req);
  }
  // O casco sempre de novo (aponta para os assets do build atual).
  await cache.add('/index.html').catch(() => {});
  for (const file of files) {
    if (await cache.match(file)) continue;
    // Um arquivo que falhe não impede os outros.
    await cache.add(file).catch(() => {});
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// O app pede de novo depois de atualizar a cópia offline (cobre um deploy novo).
self.addEventListener('message', (event) => {
  if (event.data?.type === 'precache') event.waitUntil(precache().catch(() => {}));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    // Rede primeiro; sem rede, abre o casco salvo.
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/index.html')),
    );
    return;
  }

  // Assets com hash (/assets/*) são imutáveis: cache primeiro.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(request, copy));
            }
            return res;
          }),
      ),
    );
  }
});
