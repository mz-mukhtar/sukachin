// Selling without internet. A small proxy stands between Chromium and the server; cutting it takes the
// internet away from the page and from its service worker alike.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { connect, createServer } from 'node:net';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';

// The same image tool the app uses: `magick`, or `convert` where ImageMagick 6 is installed.
const imageTool = process.env.CATALOG_IMAGE_BINARY || 'magick';

const endpoint = process.env.CDP_ENDPOINT, server = new URL(process.env.ETHIONEXT_BROWSER_URL), root = process.env.ETHIONEXT_BROWSER_RUNTIME;
assert.match(root || '', /^\/tmp\/ethionext-phase3-[a-zA-Z0-9_]+$/);
const info = JSON.parse(await readFile(`${root}/offline-info.json`, 'utf8'));
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const passed = [], exceptions = [];
await mkdir(`${root}/screenshots`, { recursive: true });

/** One "phone": its own proxy, so each can lose the internet on its own. */
async function proxy() {
    const sockets = new Set();
    let down = false, target = server;
    const listener = createServer(client => {
        if (down) return client.destroy();
        const upstream = connect(Number(target.port), target.hostname);
        for (const socket of [client, upstream]) { sockets.add(socket); socket.on('error', () => {}); socket.on('close', () => { sockets.delete(socket); client.destroy(); upstream.destroy(); }); }
        client.pipe(upstream).pipe(client);
    });
    await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));

    return { url: `http://127.0.0.1:${listener.address().port}`, cut: value => { down = value; if (value) sockets.forEach(socket => socket.destroy()); },
        /* The same address, now answered by another server: what a phone sees when the setting changes. */
        retarget: url => { target = url; sockets.forEach(socket => socket.destroy()); }, close: () => { sockets.forEach(socket => socket.destroy()); listener.close(); } };
}

async function socket(address) {
    const ws = new WebSocket(address);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    const pending = new Map(), events = [];
    let sequence = 0;
    ws.onmessage = event => {
        const message = JSON.parse(event.data);
        events.forEach(listener => listener(message));
        if (pending.has(message.id)) { const task = pending.get(message.id); pending.delete(message.id); message.error ? task.reject(new Error(message.error.message)) : task.resolve(message.result); }
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
        const id = ++sequence;
        const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 20000);
        pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject });
        ws.send(JSON.stringify({ id, method, params }));
    });

    return { send, on: listener => events.push(listener), close: () => ws.close() };
}

const browser = await socket((await (await fetch(`${endpoint}/json/version`)).json()).webSocketDebuggerUrl);

/** A tab. Tabs of one phone share a browser context: the same cookies, storage and service worker. */
async function tab(phone) {
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId: phone.context });
    const page = await socket(`${endpoint.replace('http', 'ws')}/devtools/page/${targetId}`);
    let loads = 0;
    page.on(message => {
        if (message.method === 'Page.loadEventFired') loads++;
        if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    });
    await page.send('Page.enable'); await page.send('Runtime.enable'); await page.send('Network.enable');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: true });
    const run = async expression => {
        const result = await page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description);
        return result.result.value;
    };
    const wait = async expression => {
        for (let i = 0; i < 150; i++) { try { if (await run(`!!(document.body && (${expression}))`)) return; } catch { /* the page is changing */ } await pause(100); }
        throw new Error(`timed out: ${expression}\n${await run('document.body.innerText.slice(0, 600)')}`);
    };
    const go = async (path, selector) => {
        const before = loads;
        await page.send('Page.navigate', { url: phone.proxy.url + path });
        for (let i = 0; i < 150 && loads === before; i++) await pause(100);
        await wait(`document.querySelector(${JSON.stringify(selector)})`);
    };
    const click = selector => run(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const press = label => run(`[...document.querySelectorAll('button,a')].find(element => element.textContent.trim() === ${JSON.stringify(label)}).click()`);
    const fill = (selector, value) => run(`(() => { const input = document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)}); input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const attach = async (selector, path) => {
        const document = await page.send('DOM.getDocument');
        const node = await page.send('DOM.querySelector', { nodeId: document.root.nodeId, selector });
        await page.send('DOM.setFileInputFiles', { nodeId: node.nodeId, files: [path] });
    };
    const text = () => run('document.body.innerText');
    const signal = async on => {
        phone.proxy.cut(!on);
        await page.send('Network.emulateNetworkConditions', { offline: !on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    };
    const screen = async name => {
        for (const width of [320, 360]) {
            await page.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: true }); await pause(80);
            assert.equal(await run('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true, `${name}: overflow at ${width}`);
            assert.equal(await run('/(pay|sell|retail|authui)\\.[a-z]/.test(document.body.innerText)'), false, `${name}: untranslated key`);
        }
        const shot = await page.send('Page.captureScreenshot', { format: 'png' });
        await writeFile(`${root}/screenshots/offline-${name}.png`, Buffer.from(shot.data, 'base64'));
    };

    return { page, run, wait, go, click, press, fill, attach, text, signal, screen };
}

async function phone() {
    const { browserContextId } = await browser.send('Target.createBrowserContext');

    return { context: browserContextId, proxy: await proxy() };
}

async function login(t, email, password) {
    await t.go('/login', '[name=password]'); await t.fill('[name=email]', email); await t.fill('[name=password]', password);
    await t.run(`document.querySelector('form').requestSubmit()`); await t.wait(`location.pathname === '/shop'`);
}

/** Starts the day, opens the Sell screen and waits until the phone holds everything it needs offline. */
async function ready(t) {
    await t.go('/shop/sales', 'main');
    await t.wait(`document.querySelector('[data-product]') || document.querySelector('main [name=amount]')`);
    if (await t.run(`!!document.querySelector('main [name=amount]')`)) {
        await t.fill('main [name=amount]', '100');
        if (await t.run(`!!document.querySelector('main select[name=till]')`)) await t.run(`document.querySelector('main select[name=till]').selectedIndex = 0`);
        await t.run(`document.querySelector('main [name=amount]').form.requestSubmit()`);
        await t.wait(`document.querySelector('[data-product]')`);
    }
    await t.wait(`navigator.serviceWorker.controller || false`).catch(async () => { await t.go('/shop/sales', '[data-product]'); });
    await t.wait(`document.querySelector('[data-product]')`);
    await t.run(`(async () => { for (let i = 0; i < 150; i++) {
        const shell = await caches.match('/offline-sell');
        const pack = await new Promise(resolve => { const open = indexedDB.open('ethionext'); open.onsuccess = () => { const db = open.result; if (!db.objectStoreNames.contains('packs')) return resolve(0); const all = db.transaction('packs').objectStore('packs').count(); all.onsuccess = () => resolve(all.result); }; });
        if (shell && pack) return true; await new Promise(resolve => setTimeout(resolve, 100)); } throw new Error('the phone is not ready for offline'); })()`);
}

const add = (t, name) => t.click(`[aria-label="Add ${name}"]`);
const offlineSale = async (t, names, method = 'cash') => {
    for (const name of names) await add(t, name);
    await t.wait(`document.querySelector('[data-sell]:not([disabled])')`); await t.click('[data-sell]');
    await t.wait(`document.querySelector('[data-complete]')`);
    if (method !== 'cash') { await t.click(`[data-method="${method}"]`); await t.attach('[name=payment_photo]', `${root}/offline-payment.jpg`); await t.wait(`document.querySelector('[data-preview]')`); }
    // A second tap can also land after the sale is saved but before the screen has changed. The screen scrolls up
    // straight after saving, so tap again in that very moment, and note every new write of a sale.
    await t.run(`(() => {
        const scroll = window.scrollTo;
        window.lateTap = false;
        window.scrollTo = (...where) => { window.scrollTo = scroll; queueMicrotask(() => { const button = document.querySelector('[data-complete]'); window.lateTap = !!button; button?.click(); }); scroll.apply(window, where); };
        if (!window.written) {
            const put = IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put = function (value, ...rest) { if (this.name === 'queue') (window.written[value.payload.reference] ??= new Set()).add(value.photoKey); return put.call(this, value, ...rest); };
        }
        window.written = {};
    })()`);
    await t.click('[data-complete]');
    // A second tap while the first is being saved.
    await t.run(`document.querySelector('[data-complete]')?.click()`);
    await t.wait(`document.querySelector('[data-done] [data-reference]')`);
    const reference = await t.run(`document.querySelector('[data-done] [data-reference]').textContent`);
    await pause(200);
    assert.equal(await t.run('window.lateTap'), true, 'the late second tap was made');
    assert.equal(await t.run(`window.written[${JSON.stringify(reference)}].size`), 1, 'a second tap never saves the sale again');

    return reference;
};
const drained = t => t.run(`(async () => { for (let i = 0; i < 200; i++) {
    const left = await new Promise(resolve => { const open = indexedDB.open('ethionext'); open.onsuccess = () => { const all = open.result.transaction('queue').objectStore('queue').count(); all.onsuccess = () => resolve(all.result); }; });
    if (!left) return true; await new Promise(resolve => setTimeout(resolve, 100)); } throw new Error('sales are still waiting'); })()`);
const salesOnServer = async t => { await t.go('/shop/sales/history', 'main'); return t.run(`document.querySelectorAll('[data-sale]').length`); };

/** What the phone holds for selling without internet. */
const held = t => t.run(`(async () => ({
    workers: (await navigator.serviceWorker.getRegistrations()).length,
    files: (await caches.keys()).filter(name => name.startsWith('ethionext')).length,
    lists: !(await indexedDB.databases()).some(db => db.name === 'ethionext') ? 0 : await new Promise(resolve => { const open = indexedDB.open('ethionext'); open.onsuccess = () => { const count = open.result.transaction('packs').objectStore('packs').count(); count.onsuccess = () => { open.result.close(); resolve(count.result); }; }; }),
}))()`);
const nothing = { workers: 0, files: 0, lists: 0 };
async function emptied(t) {
    for (let i = 0; i < 100; i++) {
        if (JSON.stringify(await held(t)) === JSON.stringify(nothing)) return;
        await pause(100);
    }
    assert.deepEqual(await held(t), nothing);
}

const one = await phone(), two = await phone(), three = await phone(), four = await phone();
try {
    execFileSync(imageTool, ['-size', '900x1600', 'xc:#2e7d46', `${root}/offline-payment.jpg`]);
    const owner = await tab(one);
    await login(owner, 'offline-owner@example.test', 'Offline-Owner-123');
    await ready(owner);
    assert.equal(await owner.run(`fetch('/manifest.webmanifest').then(response => response.ok)`), true);
    // Only the app's own files are kept, never a signed-in page or answer.
    const cached = await owner.run(`(async () => (await (await caches.open('ethionext-shell-v1')).keys()).map(request => new URL(request.url).pathname))()`);
    assert.ok(cached.includes('/offline-sell') && cached.every(path => path === '/offline-sell' || path.startsWith('/build/') || path.startsWith('/icons/') || path === '/manifest.webmanifest'), cached.join(' '));
    passed.push('installable, and only the empty app is kept');

    // An unfinished sale: the internet goes, the app is closed and opened again.
    await add(owner, 'Off soap'); await owner.wait(`document.querySelector('[data-total]')?.textContent.includes('45.00')`);
    await owner.signal(false);
    await owner.go('/shop/sales', '[data-product]');
    await owner.wait(`document.body.innerText.includes('No internet') && document.querySelector('[data-total]')?.textContent.includes('45.00')`);
    passed.push('unfinished sale is still there after closing the app with no internet');

    // The small product pictures are on the phone.
    const picture = `document.querySelector('[data-product="${info.products['Off coffee']}"] img')`;
    await owner.wait(`${picture}?.naturalWidth > 0 && ${picture}.src.startsWith('blob:')`);
    passed.push('product pictures show with no internet');

    // Wi-Fi with no internet behind it: the phone thinks it is online, the server does not answer.
    await owner.page.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await owner.run('window.dispatchEvent(new Event("online"))');
    await pause(1500);
    assert.ok((await owner.text()).includes('No internet') && !(await owner.run(`!!document.querySelector('[data-back-online]')`)), 'not said to be back before the server answers');
    one.proxy.cut(false);
    await owner.run('window.dispatchEvent(new Event("online"))');
    await owner.wait(`document.querySelector('[data-back-online]')`);
    await owner.signal(false);
    await owner.run('window.dispatchEvent(new Event("offline"))');
    await owner.wait(`!document.querySelector('[data-back-online]')`);
    passed.push('internet is called back only after the server answers');

    // Search and scan with no internet.
    await owner.fill('[name=product_id_query]', 'coffee');
    await owner.wait(`document.querySelectorAll('[data-product]').length === 1`);
    await owner.fill('[name=product_id_query]', '');
    const svg = renderToStaticMarkup(createElement(QRCodeSVG, { value: `https://shop.example.test/shops/${info.tenant}/products/${info.products['Off coffee']}`, size: 400, marginSize: 4, xmlns: 'http://www.w3.org/2000/svg' }));
    const luma = await owner.run(`new Promise(resolve => { const image = new Image(); image.onload = () => { const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480; const context = canvas.getContext('2d'); context.fillStyle = 'white'; context.fillRect(0, 0, 640, 480); context.drawImage(image, 120, 40, 400, 400); const pixels = context.getImageData(0, 0, 640, 480).data; let text = ''; for (let i = 0; i < pixels.length; i += 4) text += String.fromCharCode(pixels[i]); resolve(btoa(text)); }; image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(${JSON.stringify(svg)}); })`);
    const frame = Buffer.concat([Buffer.from('FRAME\n'), Buffer.from(luma, 'base64'), Buffer.alloc(640 * 480 / 2, 128)]);
    await writeFile(`${root}/camera.y4m`, Buffer.concat([Buffer.from('YUV4MPEG2 W640 H480 F10:1 Ip A1:1 C420jpeg\n'), ...Array(30).fill(frame)]));
    await owner.click('[data-open-scan]');
    await owner.wait(`document.querySelector('[data-scan-result]')?.textContent.includes('Off coffee')`);
    await owner.screen('scan');
    await owner.click('[data-scan-close]');
    passed.push('search and QR scan work with no internet');

    const first = await offlineSale(owner, []);
    assert.match(first, /^P-[A-Z0-9]{4,}$/);
    await owner.wait(`document.querySelector('[data-waiting="1"]')`);
    assert.ok((await owner.text()).includes('1 sale waiting') && (await owner.text()).includes('Waiting since'));
    await owner.screen('saved');
    await owner.click('[data-new-sale]');
    await offlineSale(owner, ['Off coffee'], 'telebirr');
    await owner.wait(`document.querySelector('[data-waiting="2"]')`);
    await owner.go('/shop', '[data-waiting="2"]');
    await owner.screen('waiting');
    passed.push('cash and telebirr sales with a photo are saved, two waiting, after a restart too');

    // The server takes the first sale but its reply never arrives.
    await owner.run(`(() => { const real = window.fetch; window.dropped = 0; window.fetch = async (path, options) => { const response = await real(path, options); if (String(path).includes('/shop/offline/sales') && !window.dropped) { window.dropped = 1; throw new TypeError('lost'); } return response; }; })()`);
    const second = await tab(one);
    await owner.signal(true);
    await owner.wait('window.dropped === 1');
    // A second open tab sends at the same time.
    await second.go('/shop/sales', 'main');
    await owner.run('window.dispatchEvent(new Event("online"))');
    await drained(second);
    assert.equal(await salesOnServer(second), 2, 'each sale arrived exactly once');
    passed.push('lost reply and a second tab: each sale arrives once');

    // After sending, the offline screen's stock does not climb back to the old numbers.
    await ready(second);
    await second.signal(false); await second.go('/shop/sales', '[data-product]');
    const shelf = () => second.run(`document.querySelector('[data-product="${info.products['Off soap']}"]').innerText`);
    const shelved = Number((await shelf()).match(/(\d+) in stock/)[1]);
    await offlineSale(second, ['Off soap']);
    await second.click('[data-new-sale]');
    // Sending works but no new price list can be had.
    await second.run(`(() => { const real = window.fetch; window.fetch = (path, options) => String(path).includes('/shop/offline/pack') ? Promise.reject(new TypeError('no list')) : real(path, options); })()`);
    await second.signal(true);
    await second.run('window.dispatchEvent(new Event("online"))');
    await drained(second);
    await pause(500);
    assert.equal(Number((await shelf()).match(/(\d+) in stock/)[1]), shelved - 1, 'stock stays taken off after the sale is sent');
    passed.push('offline stock stays right after waiting sales are sent');

    await second.go('/shop/payments', '[data-payment]');
    await second.click('[data-payment] a');
    await second.wait(`document.querySelector('[data-payment-photo]')?.naturalWidth > 0`);
    await second.go('/shop/returns?reference=' + first, '[data-sale-summary]');
    await second.go('/shop/offline', '[data-late]');
    assert.ok((await second.text()).includes('Sold ') && (await second.text()).includes(', sent '));
    await second.screen('sent-later');
    passed.push('photo followed, temporary number finds the sale, both times shown');

    // Two phones sell the last one, both with no internet.
    const seller = await tab(two);
    await login(seller, 'offline-cashier@example.test', 'Offline-Cashier-123');
    await ready(seller);
    await ready(second);
    await second.signal(false); await seller.signal(false);
    await second.go('/shop/sales', '[data-product]'); await seller.go('/shop/sales', '[data-product]');
    await offlineSale(second, ['Off last']); await offlineSale(seller, ['Off last']);
    // Day end is refused while the sale waits.
    await seller.go('/shop', '[data-waiting="1"]');
    assert.ok(!(await seller.run(`!!document.querySelector('a[href*="#my-drawer"]')`)));
    await second.signal(true); await second.go('/shop/offline', 'main');
    await seller.signal(true); await seller.go('/shop/sales', 'main');
    await drained(seller);
    await second.go('/shop', '[data-late-to-see]');
    assert.match(await second.text(), /Sales sent later: \d+ to look at/);
    await second.go('/shop/offline', '[data-shortage]');
    assert.ok((await second.text()).includes('Off last: 1'));
    assert.ok((await second.text()).includes('More was sold than the record showed'));
    await second.screen('shortage');
    passed.push('two phones sell the last item: both kept, shortage for the owner');

    // The login runs out while a sale waits: kept, and sent after signing in again.
    await ready(seller);
    await seller.signal(false); await seller.go('/shop/sales', '[data-product]');
    await offlineSale(seller, ['Off soap']);
    await seller.page.send('Network.clearBrowserCookies');
    await seller.signal(true);
    await seller.wait(`document.body.innerText.includes('Sign in again')`);
    await seller.screen('sign-in-to-send');
    await seller.wait(`document.querySelector('[data-waiting="1"]')`);
    await login(seller, 'offline-cashier@example.test', 'Offline-Cashier-123');
    await drained(seller);
    passed.push('expired login keeps the sale and sends it after signing in');

    // Already on the Sell screen when the internet goes: the same cart carries over.
    const before = await salesOnServer(second);
    await ready(second); await second.go('/shop/sales', '[data-product]');
    await second.signal(false);
    await add(second, 'Off soap');
    await second.wait(`document.querySelector('[data-go-offline]')`);
    await second.click('[data-go-offline]');
    await second.wait(`document.querySelector('[data-line]') && document.querySelector('[data-total]').textContent.includes('45.00')`);
    await offlineSale(second, []);
    await second.signal(true); await second.go('/shop/sales', 'main'); await drained(second);
    assert.equal(await salesOnServer(second), before + 1);
    passed.push('going offline on the open Sell screen keeps the cart');

    // An ordinary checkout whose reply is lost, then kept on the phone: still one sale.
    await ready(second); await second.go('/shop/sales', '[data-product]');
    await add(second, 'Off soap'); await second.wait(`document.querySelector('[data-sell]:not([disabled])')`); await second.click('[data-sell]');
    await second.wait(`document.querySelector('[data-complete]:not([disabled])')`);
    await second.run(`(() => { const real = window.fetch; window.fetch = async (path, options) => { const response = await real(path, options); if (String(path).includes('/shop/sales/checkout')) { window.fetch = real; throw new TypeError('lost'); } return response; }; })()`);
    await second.click('[data-complete]');
    await second.wait(`document.querySelector('[data-save-on-phone]')`);
    await second.click('[data-save-on-phone]');
    await drained(second); await second.wait(`document.querySelector('[data-product]')`);
    assert.equal(await salesOnServer(second), before + 2, 'the lost checkout was not sold twice');
    passed.push('lost checkout reply saved on the phone is not sold twice');

    // Added tax and a weighed item: the phone's arithmetic is the server's.
    await second.go('/shop/settings', '[name=tax_mode]');
    await second.run(`(() => { const select = document.querySelector('[name=tax_mode]'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'vat_15'); select.dispatchEvent(new Event('change', { bubbles: true })); const box = document.querySelector('[name=tax_inclusive]'); if (box.checked) box.click(); document.querySelector('[name=tax_mode]').form.requestSubmit(); })()`);
    await pause(1500);
    await ready(second); await second.go('/shop/sales', '[data-product]');
    await pause(500);
    await second.signal(false); await second.go('/shop/sales', '[data-product]');
    await add(second, 'Off sugar');
    await second.wait(`document.querySelector('[data-line] input')`);
    await second.fill('[data-line] input', '0.333');
    await second.wait(`document.querySelector('[data-total]').textContent.includes('36.51')`);
    await offlineSale(second, []);
    await second.signal(true); await second.go('/shop/offline', '[data-late]');
    await drained(second);
    await second.go('/shop/offline', '[data-late]');
    assert.equal(await second.run(`document.querySelectorAll('[data-flag="total_differs"]').length`), 0, 'phone and server agree to the cent');
    assert.ok((await second.text()).includes('36.51'));
    passed.push('added tax and kilograms: the phone and the server agree');

    // Another person on the same phone sees nothing of the first.
    await seller.click('[data-logout]');
    await seller.wait(`location.pathname !== '/shop'`);
    await seller.signal(false);
    await seller.go('/offline-sell', '[data-no-pack]');
    assert.ok(!(await seller.text()).includes('Off coffee'));
    passed.push('after signing out the phone shows nobody’s shop');

    // Switched off, as for the launch, on a phone that already has all of it.
    const off = new URL(process.env.ETHIONEXT_OFF_URL);
    const upgraded = await tab(three);
    await login(upgraded, 'offline-owner@example.test', 'Offline-Owner-123');
    await ready(upgraded);
    const had = await held(upgraded);
    assert.ok(had.workers === 1 && had.files === 1 && had.lists === 1, JSON.stringify(had));
    three.proxy.retarget(off);
    await upgraded.go('/shop/sales', '[data-product]');
    await emptied(upgraded);
    await upgraded.go('/shop/sales', '[data-product]');
    await pause(1500);
    assert.deepEqual(await held(upgraded), nothing, 'nothing is put back on the next visit');
    for (const address of ['/offline-sell', '/shop/offline', '/shop/offline/pack', '/ping']) {
        assert.equal(await upgraded.run(`fetch(${JSON.stringify(address)}, { headers: { Accept: 'application/json' } }).then(response => response.status)`), 404, address);
    }
    assert.equal(await upgraded.run(`document.querySelectorAll('a[href$="/shop/offline"], a[href$="/offline-sell"]').length`), 0);
    passed.push('switched off: the worker, its files and the price list leave the phone, and the offline pages are gone');

    // Adding the app to the home screen does not depend on the worker.
    assert.equal(await upgraded.run(`fetch(document.querySelector('link[rel=manifest]').href).then(response => response.ok)`), true);
    const installable = (await upgraded.page.send('Page.getInstallabilityErrors')).installabilityErrors.map(error => error.errorId).filter(id => id !== 'in-incognito');
    assert.deepEqual(installable, [], 'can still be added to the home screen');
    passed.push('switched off: still installable');

    const soldBefore = await salesOnServer(upgraded);
    await upgraded.go('/shop/sales', '[data-product]');
    await add(upgraded, 'Off soap'); await upgraded.wait(`document.querySelector('[data-sell]:not([disabled])')`); await upgraded.click('[data-sell]');
    await upgraded.wait(`document.querySelector('[data-complete]:not([disabled])')`);
    const refused = async () => {
        await upgraded.click('[data-complete]');
        await upgraded.wait(`document.body.innerText.includes('No internet. Try again.') && document.querySelector('[data-complete]:not([disabled])')`);
        await pause(300);
        assert.equal(await upgraded.run(`!!document.querySelector('[data-done]')`), false, 'never shown as done');
        assert.equal(await upgraded.run(`location.pathname`), '/shop/sales');
        assert.equal(await upgraded.run(`!!document.querySelector('[data-save-on-phone], [data-go-offline], [data-waiting]')`), false);
        assert.ok(await upgraded.run(`Object.keys(localStorage).some(key => key.startsWith('retail-cart:') && /"rows":\\[\\{|"pending":\\{/.test(localStorage.getItem(key)))`), 'the cart is kept');
    };
    await upgraded.signal(false);
    await refused();
    await upgraded.screen('no-internet');
    // Wi-Fi with nothing behind it: the phone believes it is online.
    await upgraded.page.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await refused();
    await upgraded.signal(true);
    await upgraded.click('[data-complete]');
    await upgraded.wait(`document.querySelector('[data-done]')`);
    await upgraded.click('[data-new-sale]');
    assert.equal(await salesOnServer(upgraded), soldBefore + 1, 'sold once, after the internet came back');
    assert.deepEqual(await held(upgraded), nothing);
    passed.push('switched off: with no internet the sale says so, keeps the cart and is sold once later');

    // Adding an item with no internet says the same, with a way to try again.
    await upgraded.go('/shop/sales', '[data-product]');
    await upgraded.signal(false);
    await add(upgraded, 'Off coffee');
    await upgraded.wait(`document.body.innerText.includes('No internet. Try again.')`);
    assert.equal(await upgraded.run(`document.querySelector('[data-sell]').disabled`), true);
    assert.equal(await upgraded.run(`!!document.querySelector('[data-go-offline]')`), false);
    await upgraded.signal(true);
    passed.push('switched off: the Sell screen offers only to try again');

    // A phone that never had it gets nothing.
    four.proxy.retarget(off);
    const fresh = await tab(four);
    await login(fresh, 'offline-cashier@example.test', 'Offline-Cashier-123');
    await fresh.go('/shop/sales', 'main');
    await pause(2000);
    assert.deepEqual(await held(fresh), nothing);
    assert.equal(await fresh.run(`indexedDB.databases().then(list => list.length)`), 0, 'no storage is made');
    passed.push('switched off: a new phone keeps nothing');

    assert.deepEqual(exceptions, []);
    console.log(JSON.stringify({ passed, javascriptExceptions: exceptions }, null, 2));
} finally {
    for (const device of [one, two, three, four]) { await browser.send('Target.disposeBrowserContext', { browserContextId: device.context }).catch(() => {}); device.proxy.close(); }
    browser.close();
}
