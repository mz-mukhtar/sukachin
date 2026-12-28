/*
 * Keeps the empty selling app on the phone so it opens with no internet.
 * Only the app's own files and the data-free shell are stored. Signed-in pages and server answers never are.
 */
const CACHE = 'ethionext-shell-v1';
const SHELL = '/offline-sell';
const EXTRA = ['/manifest.webmanifest', '/icons/icon-192.png'];

/* The files selling needs: the app itself and the offline screen, with everything they load. */
async function files() {
    const manifest = await (await fetch('/build/manifest.json', { cache: 'no-store' })).json();
    const wanted = new Set();
    const seen = new Set();
    const walk = key => {
        const entry = manifest[key];
        if (!entry || seen.has(key)) return;
        seen.add(key);
        [entry.file, ...(entry.css || []), ...(entry.assets || [])].forEach(file => wanted.add('/build/' + file));
        (entry.imports || []).forEach(walk);
        /* The app entry lazily loads every page; only the offline screen's own lazy parts are needed. */
        if (key !== 'resources/js/app.jsx') (entry.dynamicImports || []).forEach(walk);
    };
    ['resources/js/app.jsx', 'resources/css/app.css', 'resources/js/Pages/Offline/Sell.jsx'].forEach(walk);

    return [...wanted];
}

async function refresh() {
    const cache = await caches.open(CACHE);
    const wanted = await files();
    let changed = false;
    for (const file of [...wanted, ...EXTRA]) {
        if (!(await cache.match(file))) {
            await cache.add(file);
            changed = true;
        }
    }
    /* This runs on every page load, so the shell is fetched again only when the app itself has changed. */
    if (changed || !(await cache.match(SHELL))) {
        const shell = await fetch(SHELL, { cache: 'no-store', credentials: 'omit' });
        if (shell.ok) await cache.put(SHELL, shell);
    }
    /* Old build files go only after every new one is stored. */
    for (const request of await cache.keys()) {
        const path = new URL(request.url).pathname;
        if (path.startsWith('/build/') && !wanted.includes(path)) await cache.delete(request);
    }
}

self.addEventListener('install', event => event.waitUntil(refresh().then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
    if (event.data === 'refresh') event.waitUntil(refresh().catch(() => {}));
});

self.addEventListener('fetch', event => {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin) return;
    if (url.pathname.startsWith('/build/') || EXTRA.includes(url.pathname)) {
        event.respondWith(caches.match(url.pathname).then(found => found || fetch(request)));

        return;
    }
    const selling = url.pathname === SHELL || url.pathname === '/shop' || url.pathname.startsWith('/shop/');
    if (request.mode === 'navigate' && selling) {
        event.respondWith(fetch(request).catch(() => caches.match(SHELL)));
    }
});
