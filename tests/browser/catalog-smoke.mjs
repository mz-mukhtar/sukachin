import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const endpoint = process.env.CDP_ENDPOINT || 'http://127.0.0.1:19224';
const url = process.env.ETHIONEXT_BROWSER_URL || 'http://127.0.0.1:18093';
const root = process.env.ETHIONEXT_BROWSER_RUNTIME;
assert.match(root || '', /^\/tmp\/ethionext-phase3-[a-zA-Z0-9_]+$/);
for (const address of [endpoint, url]) assert.equal(new URL(address).hostname, '127.0.0.1');
await mkdir(`${root}/screenshots`, { recursive: true });
const fixture = JSON.parse(await readFile(`${root}/browser-info.json`, 'utf8'));
const target = await (await fetch(`${endpoint}/json/new?about:blank`, { method: 'PUT' })).json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
const pending = new Map(), exceptions = [], screens = [];
let sequence = 0, loads = 0;
socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Page.loadEventFired') loads++;
    if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') exceptions.push('console.error');
    if (pending.has(message.id)) {
        const task = pending.get(message.id); pending.delete(message.id);
        message.error ? task.reject(new Error(message.error.message)) : task.resolve(message.result);
    }
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
    pending.set(id, { resolve: result => { clearTimeout(timer); resolve(result); }, reject: error => { clearTimeout(timer); reject(error); } });
    socket.send(JSON.stringify({ id, method, params }));
});
const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    assert.ok(!result.exceptionDetails, result.exceptionDetails?.text);
    return result.result.value;
};
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(expression) {
    for (let i = 0; i < 120; i++) { if (await evaluate(`!!(${expression})`)) return; await pause(100); }
    throw new Error(`Browser condition timed out: ${expression}`);
}
async function navigate(path, selector) {
    const before = loads;
    await send('Page.navigate', { url: path.startsWith('http') ? path : url + path });
    for (let i = 0; i < 100 && loads === before; i++) await pause(100);
    assert.ok(loads > before, `Navigation failed: ${path}`);
    await waitFor(`document.querySelector(${JSON.stringify(selector)})`);
}
const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const fill = (selector, value) => evaluate(`(()=>{const input=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(input.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(value)});input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
const submit = selector => evaluate(`document.querySelector(${JSON.stringify(selector || 'main form')}).requestSubmit()`);
async function attach(selector, path) {
    const document = await send('DOM.getDocument');
    const node = await send('DOM.querySelector', { nodeId: document.root.nodeId, selector });
    await send('DOM.setFileInputFiles', { nodeId: node.nodeId, files: [path] });
}
async function screen(name) {
    for (const width of [320, 360, 390, 768, 1440]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: false }); await pause(80);
        assert.equal(await evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth'), true, `${name}: overflow at ${width}`);
        if (['Shop portal', 'Product detail', 'CSV preview', 'Create product', 'Listing preview', 'Open my shop', 'Invalid price', 'Published'].includes(name) && [360, 1440].includes(width)) {
            const screenshot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
            await writeFile(`${root}/screenshots/${name.toLowerCase().replaceAll(' ', '-')}-${width}.png`, Buffer.from(screenshot.data, 'base64'));
        }
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: true });
    for (const locale of ['am', 'om', 'en']) {
        const more = await evaluate("!!document.querySelector('[aria-controls=portal-drawer]')");
        if (more) await click('[aria-controls=portal-drawer]');
        await evaluate(`(()=>{const select=document.querySelector('dialog[open] select') || document.querySelector('header select');select.value='${locale}';select.dispatchEvent(new Event('change',{bubbles:true}));})()`);
        await waitFor(`document.documentElement.lang==='${locale}'`);
        if (more) await click('#portal-drawer button');
        assert.equal(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true, `${name}: overflow in ${locale}`);
        assert.equal(await evaluate('/owner\\.|catalogui\\.|adminui\\.|authui\\./.test(document.body.innerText)'), false, `${name}: untranslated keys in ${locale}`);
    }
    screens.push(name);
}
// A fresh incognito target renders the directory without the owner's cookies.
async function customerSees(name, destination = url, price = null) {
    const version = await (await fetch(`${endpoint}/json/version`)).json();
    const browser = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { browser.onopen = resolve; browser.onerror = reject; });
    let id = 0;
    function command(method, params = {}, sessionId) {
        return new Promise((resolve, reject) => {
            const request = ++id;
            const timer = setTimeout(() => reject(new Error(`Customer browser timeout: ${method}`)), 10000);
            browser.onmessage = event => {
                const reply = JSON.parse(event.data);
                if (reply.id !== request) return;
                clearTimeout(timer);
                if (reply.error) reject(new Error(reply.error.message));
                else resolve(reply.result);
            };
            browser.send(JSON.stringify({ id: request, method, params, sessionId }));
        });
    }
    try {
        const { browserContextId } = await command('Target.createBrowserContext', { disposeOnDetach: true });
        const { targetId } = await command('Target.createTarget', { url: destination, browserContextId });
        const { sessionId } = await command('Target.attachToTarget', { targetId, flatten: true });
        await command('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: true }, sessionId);
        for (let i = 0; i < 80; i++) {
            const { result } = await command('Runtime.evaluate', {
                expression: price ? `document.querySelector('main h1') && document.querySelector('main h1').textContent === ${JSON.stringify(name)} && document.body.innerText.includes(${JSON.stringify(price)}) && !!document.querySelector('main a[href^="tel:"]') && document.documentElement.scrollWidth <= 360` : `document.querySelector('#directory') && [...document.querySelectorAll('#directory [data-item] span')].some(el => el.textContent === ${JSON.stringify(name)})`,
                returnByValue: true,
            }, sessionId);
            if (result.type === 'boolean') return result.value;
            await pause(100);
        }
        throw new Error('Anonymous directory did not render.');
    } finally { browser.close(); }
}
async function api(path) { return evaluate(`fetch(${JSON.stringify(path)},{headers:{Accept:'application/json'}}).then(r=>r.status)`); }
async function login(email, password) {
    await navigate('/login', '[name=password]'); await fill('[name=email]', email); await fill('[name=password]', password); await submit('form'); await waitFor('location.pathname==="/shop"');
}
try {
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.clearBrowserCookies');
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: true });
    await navigate('/login', '[name=password]');
    await fill('[name=email]', 'new-owner@example.test'); await fill('[name=password]', 'New-Owner-123'); await submit('form');
    await waitFor('document.querySelector("[name=code]")');
    await submit('form');
    await waitFor('document.querySelector("[role=status]")');
    const mail = JSON.parse(await readFile(process.env.ETHIONEXT_BROWSER_MAILBOX, 'utf8'));
    await fill('[name=code]', mail.findLast(message => message.to === 'new-owner@example.test' && message.code).code);
    await submit('form:has([name=code])');
    await waitFor('document.querySelector("main a[href$=\\"/products/create\\"]")');
    await screen('Shop portal');
    await evaluate('document.querySelector("[aria-controls=portal-drawer]").focus()');
    await click('[aria-controls=portal-drawer]'); await waitFor('document.querySelector("#portal-drawer").open');
    assert.equal(await evaluate('document.querySelector("#portal-drawer").contains(document.activeElement)'), true);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await waitFor('!document.querySelector("#portal-drawer").open');
    assert.equal(await evaluate('document.activeElement.getAttribute("aria-controls")'), 'portal-drawer');
    await click('main a[href$="/products/create"]'); await waitFor('document.querySelector("[data-save]")');
    await screen('Create product');
    assert.equal(await evaluate('document.querySelector("[name=selling_price]").value'), '');
    await fill('[name=name]', 'Browser Catalog Product'); await fill('[name=sku]', 'BROWSER-SKU');
    await attach('[name=image]', `${root}/test-image.png`); await waitFor('document.querySelector("[data-photo] img")');
    // New products are shown to buyers unless switched off; this one is published later, from its preview.
    await click('[name=is_published_publicly]');
    await click('summary'); await fill('[name=barcode]', 'BAD CODE'); await click('summary');
    await fill('[name=selling_price]', '-1'); await submit();
    await waitFor('document.activeElement.name === "selling_price" && document.querySelector("details").open');
    assert.equal(await evaluate('document.querySelector("[name=name]").value'), 'Browser Catalog Product');
    assert.equal(await evaluate('document.querySelector("[name=sku]").value'), 'BROWSER-SKU');
    assert.equal(await evaluate('document.querySelector("[name=barcode]").value'), 'BAD CODE');
    await screen('Invalid price');
    await fill('[name=barcode]', 'BROWSER-BARCODE'); await fill('[name=selling_price]', '89.25'); await submit();
    await waitFor('document.querySelector("[data-history]") && !document.querySelector("[name=sku]")');
    const productPath = await evaluate('location.pathname'); await screen('Product detail');
    await waitFor('document.querySelector("main img")?.naturalWidth === 2');
    async function publication(button, status) {
        await click('main a[href$="/preview"]');
        await waitFor('location.pathname.endsWith("/preview") && document.querySelector("main article img")?.naturalWidth === 2');
        assert.equal(await evaluate('document.querySelector("main article").innerText.includes("89.25")'), true);
        if (button === 'Publish' && !screens.includes('Listing preview')) await screen('Listing preview');
        await evaluate(`[...document.querySelectorAll('main button')].find(b => b.innerText === ${JSON.stringify(button)}).click()`);
        await waitFor(`location.pathname === ${JSON.stringify(productPath)} && document.querySelector('main').innerText.includes(${JSON.stringify(status)})`);
    }
    assert.equal(await customerSees('Browser Catalog Product'), false);
    await publication('Publish', 'Buyers can see it');
    await screen('Published');
    assert.equal(await customerSees('Browser Catalog Product'), true);
    let printedUrl;
    async function narrow() {
        await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: true });
        assert.ok(await evaluate('document.documentElement.scrollWidth <= 320'), 'fits the narrowest phone');
        await send('Emulation.clearDeviceMetricsOverride');
    }
    if (process.env.ETHIONEXT_LABEL_ORIGIN) {
        await click('main a[href$="/label"]');
        await waitFor('document.querySelector("article svg")');
        const fallback = await evaluate('document.querySelector("article p:last-child").textContent');
        assert.equal(new URL(fallback).origin, process.env.ETHIONEXT_LABEL_ORIGIN);
        await narrow();
        await click('[data-stickers]'); await waitFor('document.querySelector("[data-print]:not([disabled])")');
        await narrow();
        const pdf = await send('Page.printToPDF', { printBackground: true, displayHeaderFooter: false, preferCSSPageSize: true, scale: 1 });
        const prefix = root + '/screenshots/stickers';
        await writeFile(prefix + '.pdf', Buffer.from(pdf.data, 'base64'));
        const pageInfo = execFileSync('pdfinfo', [prefix + '.pdf'], { encoding: 'utf8' });
        assert.match(pageInfo, /Pages:\s+1\b/);
        assert.match(pageInfo, /Page size:.*A4/);
        execFileSync('pdftoppm', ['-r', '200', '-png', prefix + '.pdf', prefix]);
        const codes = execFileSync('zbarimg', ['--quiet', '--raw', prefix + '-1.png'], { encoding: 'utf8' }).trim().split('\n');
        printedUrl = codes[0];
        assert.equal(codes.length, 24);
        assert.ok(codes.every(code => code === fallback));
        // A very long Amharic and Oromo name stays inside its sticker, and the sheet stays one page.
        await send('Emulation.setEmulatedMedia', { media: 'print' });
        const long = await evaluate(`(() => {
            const sticker = document.querySelector('.sheet .sticker');
            sticker.querySelector('.sticker-shop').textContent = 'Buna ' + 'Gabaakofii'.repeat(13);
            sticker.querySelector('.sticker-name').textContent = 'በአዲስአበባ ' + 'የተጠበሰቡና'.repeat(18);
            const outer = sticker.getBoundingClientRect(), words = sticker.querySelector('.sticker-words').getBoundingClientRect();
            return { fits: sticker.scrollWidth <= sticker.clientWidth && words.bottom <= outer.bottom && words.right <= outer.right,
                controls: getComputedStyle(document.querySelector('.controls')).display, width: outer.width, qr: sticker.querySelector('svg').getBoundingClientRect().width };
        })()`);
        assert.ok(long.fits && long.controls === 'none' && Math.abs(long.width - 70 * 96 / 25.4) < 1 && Math.abs(long.qr - 27 * 96 / 25.4) < 1, JSON.stringify(long));
        const stress = await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false });
        await writeFile(prefix + '-long.pdf', Buffer.from(stress.data, 'base64'));
        assert.match(execFileSync('pdfinfo', [prefix + '-long.pdf'], { encoding: 'utf8' }), /Pages:\s+1\b/);
        await send('Emulation.setEmulatedMedia', { media: '' });
        await click('[data-paper=roll]');
        const roll = await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false });
        await writeFile(prefix + '-roll.pdf', Buffer.from(roll.data, 'base64'));
        assert.match(execFileSync('pdfinfo', [prefix + '-roll.pdf'], { encoding: 'utf8' }), /Pages:\s+24\b/);
        assert.ok(await customerSees('Browser Catalog Product', printedUrl, '89.25'));
        await navigate(productPath, '[data-history]');
    }
    async function toggleShopListing() {
        await navigate('/shop/settings', '[name=is_public_in_directory]');
        await click('[name=is_public_in_directory]'); await submit('main form');
        await waitFor('document.querySelector("main [role=status]")');
        await navigate(productPath, '[data-history]');
    }
    await toggleShopListing();
    assert.equal(await evaluate('document.querySelector("main").innerText.includes("Customers cannot see this shop")'), true);
    assert.equal(await customerSees('Browser Catalog Product'), false);
    await toggleShopListing();
    await publication('Unpublish', 'Only your shop can see it');
    if (printedUrl) assert.equal((await fetch(printedUrl)).status, 404);
    assert.equal(await customerSees('Browser Catalog Product'), false);
    await publication('Publish', 'Buyers can see it');
    if (printedUrl) assert.equal((await fetch(printedUrl)).status, 200);
    await navigate('/shop/categories', 'main h1'); await screen('Categories');
    await click('main section > button'); await waitFor('document.querySelector("dialog[open] [name=name]")');
    await fill('dialog[open] [name=name]', 'Browser Category'); await fill('dialog[open] [name=description]', 'Catalog category description'); await submit('dialog[open] form');
    await waitFor('!document.querySelector("dialog[open]") && document.body.innerText.includes("Browser Category")');
    await evaluate(`Array.from(document.querySelectorAll('article button')).find(b=>b.innerText==='Edit').click()`);
    await fill('dialog[open] [name=name]', 'Browser Category Updated'); await submit('dialog[open] form'); await waitFor('!document.querySelector("dialog[open]") && document.body.innerText.includes("Browser Category Updated")');
    await navigate('/shop/suppliers', 'main h1'); await screen('Suppliers');
    await click('main section > button'); await waitFor('document.querySelector("dialog[open] [name=name]")');
    await fill('dialog[open] [name=name]', 'Browser Supplier'); await fill('dialog[open] [name=email]', 'supplier-ui@example.test'); await submit('dialog[open] form'); await waitFor('!document.querySelector("dialog[open]") && document.body.innerText.includes("Browser Supplier")');
    await navigate(`${productPath}/edit`, '[name=sku]'); await screen('Edit product'); await fill('[name=name]', 'Browser Catalog Product Updated'); await fill('[name=selling_price]', '93.75'); await submit('form:has([name=selling_price])'); await waitFor('!document.querySelector("[name=sku]") && document.body.innerText.includes("Browser Catalog Product Updated")');
    assert.equal(await customerSees('Browser Catalog Product Updated'), true);
    if (printedUrl) assert.ok(await customerSees('Browser Catalog Product Updated', printedUrl, '93.75'));
    await navigate('/shop/products', 'table'); await screen('Product list'); await fill('[name=search]', 'BROWSER-SKU'); await submit(); await waitFor('location.search.includes("search=BROWSER-SKU")'); assert.equal(await evaluate('document.querySelectorAll("tbody tr").length'), 1);
    await navigate('/shop/catalog-imports', '[name=file]'); await screen('CSV import');
    await writeFile(`${root}/catalog-ui.csv`, 'sku,barcode,category_slug,name,description,unit,selling_price\nBROWSER-CSV,,,Browser CSV Product,Metadata only,pcs,12.34\n');
    await attach('[name=file]', `${root}/catalog-ui.csv`); await submit(); await waitFor('document.querySelector("[name=confirm]")'); await screen('CSV preview'); await click('[name=confirm]'); await submit('main section section form'); await waitFor('document.body.innerText.includes("Import completed.")');
    assert.equal(await api(`/shop/products/${fixture.foreign_product_id}`), 404);
    await navigate(productPath, '[data-history]');
    await click('[data-lifecycle]'); await waitFor('document.querySelector("dialog[open]")'); await screen('Stop selling'); await submit('dialog[open] form'); await waitFor('!document.querySelector("dialog[open]") && document.querySelector("main").innerText.includes("Not for sale now")');
    assert.equal(await customerSees('Browser Catalog Product Updated'), false);
    await navigate('/', '#directory'); assert.equal(await evaluate('document.querySelector("#directory").innerText.includes("Browser Catalog Product Updated")'), false);
    await navigate(productPath, 'main h1'); await click('[data-lifecycle]'); await waitFor('document.querySelector("dialog[open]")'); await submit('dialog[open] form'); await waitFor('document.querySelector("main [role=switch]")');
    await click('[aria-controls=portal-drawer]'); await click('dialog[open] nav button'); await waitFor('location.pathname==="/"');
    await login('catalog-cashier@example.test', 'Catalog-Cashier-123'); await navigate('/shop/products', 'table'); await screen('Cashier catalog');
    assert.equal(await api('/shop/suppliers'), 403); assert.equal(await api('/shop/products/create'), 403); assert.equal(await api('/shop/catalog-imports'), 403);
    assert.equal(await evaluate('document.querySelectorAll("aside a[href$=\\\"/shop/suppliers\\\"]").length'), 0);
    assert.equal(await evaluate('document.body.innerText.includes("Add a product")'), false);
    assert.deepEqual(exceptions, []);
    await mkdir(`${root}/screenshots`, { recursive: true });
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    await writeFile(`${root}/screenshots/catalog-cashier.png`, Buffer.from(shot.data, 'base64'));
    console.log(JSON.stringify({ screens, printedLabel: printedUrl ? 'PDF decoded and same HTTPS URL opened anonymously before and after rename and price change' : 'optional print tools not selected', widths: [320, 360, 390, 768, 1440], languages: ['en', 'am', 'om'], mobileDrawer: 'focus and Escape verified', catalog: 'verified owner opened a new shop, added a product with a photo after correcting price and barcode, previewed, published, edited, stopped and sold it again', anonymousDirectory: 'draft hidden, published visible, hidden shop absent, unpublished absent, archived absent', media: 'uploaded, decoded and rendered', csv: 'previewed and committed', tenantDenial: 404, cashierRestrictions: 403, javascriptExceptions: exceptions }, null, 2));
} catch (error) {
    console.error(JSON.stringify({ failed: error.message, exceptions, alerts: await evaluate('Array.from(document.querySelectorAll("[role=alert]")).map(e=>e.innerText)') }));
    throw error;
} finally {
    socket.close();
    await (await fetch(`${endpoint}/json/close/${target.id}`)).text();
}
