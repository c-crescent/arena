// Service worker for phones (see src/web/install.ts). The build fills in VERSION and FILES (vite.config.ts).
// The game's own files are kept per version and served from the device, so an installed game starts offline.
// A new version installs in the background and waits; the page activates it between matches.
// Card pictures from the wiki are not kept (see install.ts): they load from the network as on a computer.
const VERSION = self.__VERSION__;
const FILES = self.__FILES__;
const GAME = `game-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(GAME).then((cache) => cache.addAll(['./', ...FILES])));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('game-') && key !== GAME) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'activate') void self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') { e.respondWith(game('./', request)); return; }
  e.respondWith(game(request, request));
});

// The version's own copy first, so the page and its scripts always match; the network only for anything not kept.
async function game(key, request) {
  const cache = await caches.open(GAME);
  return (await cache.match(key, { ignoreSearch: true, ignoreVary: true })) ?? fetch(request);
}
