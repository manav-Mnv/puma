// Saves the EDGE website in the browser. Files under these paths have a new name in every
// release, so a saved copy is never out of date. Pages always come from the internet first.
const CACHE = 'edge-site-1';
const MAX_FILES = 80;
const isFile = (url) => url.origin === location.origin && /^\/(_expo\/static|assets)\//.test(url.pathname);

/** The scripts and styles that a page names. Without its script the page never starts. */
async function filesOf(page) {
  const named = (await page.clone().text()).matchAll(/"(\/_expo\/static\/[^"]+)"/g);
  return [...named].map(([, path]) => location.origin + path);
}

async function save(request, response) {
  // For a missing file the server answers with a web page. Saving that would break the site.
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) return;
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
  const keys = (await cache.keys()).filter(({ url }) => isFile(new URL(url)));
  const home = await cache.match('/');
  const needed = home ? await filesOf(home) : [];
  const old = keys.slice(0, Math.max(0, keys.length - MAX_FILES)).filter(({ url }) => !needed.includes(url));
  await Promise.all(old.map((key) => cache.delete(key)));
}

async function saveHome() {
  const response = await fetch('/');
  if (!response.ok) return;
  // A new version may be out since the files were saved. Then keep the older page, which has its files.
  const cache = await caches.open(CACHE);
  const saved = await Promise.all((await filesOf(response)).map((url) => cache.match(url)));
  if (saved.every(Boolean)) await cache.put('/', response);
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
