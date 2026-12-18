/* Service worker: makes Finger tweak check work offline after the first visit.
   - The page files (HTML, logic.js) are network-first, so updates show up as soon as you're online,
     with the cached copy used when offline.
   - The hand tracker (mp/) and the font are large and rarely change, so they are cache-first.
     Bump ASSETS when anything in mp/ or fonts/ changes, so old copies are dropped. */
const SHELL = 'ftc-shell-v1';
const ASSETS = 'ftc-assets-v1';
const SHELL_FILES = ['./', 'index.html', 'logic.js'];
const ASSET_FILES = ['fonts/archivo-latin-wght.woff2'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    // Add files one by one so a single missing file doesn't stop the worker from installing.
    const add = (name, files) => caches.open(name).then(c => Promise.allSettled(files.map(f => c.add(f))));
    await Promise.all([add(SHELL, SHELL_FILES), add(ASSETS, ASSET_FILES)]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keep = [SHELL, ASSETS];
    for (const k of await caches.keys()) if (k.startsWith('ftc-') && !keep.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

const isAsset = path => /\/(mp|fonts)\//.test(path);

async function cacheFirst(req) {
  const hit = await caches.match(req, {cacheName: ASSETS});
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') { const c = await caches.open(ASSETS); await c.put(req, res.clone()); }
  return res;
}

async function networkFirst(req) {
  try {
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') { const c = await caches.open(SHELL); await c.put(req, res.clone()); }
    return res;
  } catch (err) {
    const hit = await caches.match(req, {cacheName: SHELL, ignoreSearch: true})
      || (req.mode === 'navigate' && (await caches.match('./', {cacheName: SHELL}) || await caches.match('index.html', {cacheName: SHELL})));
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || req.headers.has('range')) return;
  e.respondWith(isAsset(url.pathname) ? cacheFirst(req) : networkFirst(req));
});
