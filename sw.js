/* Build replaces these constants with the content revision and production asset list. */
const revision = '__REVISION__';
const files = /* __CORE__ */ [];
const scope = self.registration.scope;
const prefix = 'pet-twin:' + scope + ':';
const cacheName = prefix + revision;
const core = files.map(file => new URL(file, scope).href);
const entry = new URL('index.html', scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(core.map(url => new Request(url, {cache: 'reload'})));
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type === 'ACTIVATE_UPDATE') event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const path = url.origin + url.pathname;
  const navigation = event.request.mode === 'navigate' && (path === scope || path === entry);
  if (!navigation && !core.includes(path)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(navigation ? entry : path) || fetch(event.request);
  })());
});
