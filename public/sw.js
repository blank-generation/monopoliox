// Opens the app instantly on bad wifi. Game data always comes live from the server.
const CACHE = 'app-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

async function save(key, response) {
  if (response.ok) await (await caches.open(CACHE)).put(key, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    // Every page is the same shell, so new versions arrive on the next load.
    event.respondWith(
      fetch(request)
        .then((response) => save('/', response))
        .catch(async () => (await caches.match('/')) ?? Response.error()),
    );
  } else if (url.pathname.startsWith('/assets/')) {
    // File names contain a content hash, so a cached copy never goes stale.
    event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request).then((response) => save(request, response))));
  }
});
