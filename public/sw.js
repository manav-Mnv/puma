// Saves the EDGE website in the browser. Files under these paths have a new name in every
// release, so a saved copy is never out of date. Pages always come from the internet first.
const CACHE = 'edge-site-1';
const MAX_FILES = 80;
const isFile = (url) => url.origin === location.origin && /^\/(_expo\/static|assets)\//.test(url.pathname);

async function save(request, response) {
  // For a missing file the server answers with a web page. Saving that would break the site.
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) return;
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
  const keys = (await cache.keys()).filter(({ url }) => isFile(new URL(url)));
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_FILES)).map((key) => cache.delete(key)));
}

async function saveHome() {
  const response = await fetch('/');
  if (response.ok) await (await caches.open(CACHE)).put('/', response);
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// The page sends the files it used: they are saved together with the page that needs them.
self.addEventListener('message', (event) => {
  if (!Array.isArray(event.data)) return;
  const files = event.data.filter((url) => isFile(new URL(url)));
  event.waitUntil(
    Promise.all(
      files.map(async (url) => {
        if (!(await caches.match(url))) await save(url, await fetch(url));
      })
    )
      .then(saveHome)
      .catch(() => {})
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate') {
    // No internet: open the saved page. The app then shows the right screen itself.
    event.respondWith(fetch(request).catch(async () => (await caches.match('/')) ?? Response.error()));
  } else if (isFile(new URL(request.url))) {
    event.respondWith(
      caches.match(request).then(async (saved) => {
        if (saved) return saved;
        const response = await fetch(request);
        event.waitUntil(save(request, response.clone()).catch(() => {}));
        return response;
      })
    );
  }
});
