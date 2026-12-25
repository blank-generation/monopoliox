// Opens the app instantly on bad wifi. Game data always comes live from the server.
const CACHE = 'app-v2';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);

const isPage = (response) => (response.headers.get('Content-Type') ?? '').includes('text/html');

async function save(key, response) {
  // Cloudflare answers a missing file with the home page. Right after a publish that can
  // happen to a real file for a few seconds, and saving it would break the app for good.
  if (response.ok && isPage(response) === (key === '/')) await (await caches.open(CACHE)).put(key, response.clone());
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
