// Keeps the rack so that it opens with no network. vite.config.ts fills in the version and the
// files, and writes this out as sw.js.
//
// Discobot is at the same address, and its own worker deletes every cache whose name starts with
// "discobot-". So this one's start with "rack-app-", and it deletes no others.
const PREFIX = 'rack-app-', CACHE = `${PREFIX}__VERSION__`;
const FILES = __FILES__;
const HOME = new URL('./', self.location).href;

// Fetched anew, not from the browser's own cache, which may have the files of the build before.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES.map(file => new Request(new URL(file, HOME), { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(name => name.startsWith(PREFIX) && name !== CACHE).map(name => caches.delete(name))))
    .then(() => self.clients.claim()));
});

// Hosts add headers that would make a request miss the copy kept at install.
const kept = async (what) => (await caches.open(CACHE)).match(what, { ignoreSearch: true, ignoreVary: true });

// The code of the larger modules is only fetched when one is first used, and is kept from then on.
const fetched = async (request) => {
  const response = await fetch(request);
  if (response.ok && /\.(wasm|txt)$/.test(request.url)) await (await caches.open(CACHE)).put(request.url, response.clone());
  return response;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(HOME)) return;
  // Files under assets/ are named after what is in them, so a kept one is never old.
  if (request.url.startsWith(`${HOME}assets/`)) { event.respondWith(kept(request).then(found => found || fetched(request))); return; }
  // The rest is the newest there is, or what was kept when there is no network.
  event.respondWith(fetch(request).catch(async (error) => {
    const found = await kept(request.mode === 'navigate' ? './' : request);
    if (found) return found;
    throw error;
  }));
});
