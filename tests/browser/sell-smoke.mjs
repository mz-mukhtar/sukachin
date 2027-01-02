import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';

// The same image tool the app uses: `magick`, or `convert` where ImageMagick 6 is installed.
const imageTool = process.env.CATALOG_IMAGE_BINARY || 'magick';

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
    for (let i = 0; i < 120; i++) { if (await evaluate(`!!(document.body && (${expression}))`)) return; await pause(100); }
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
        if (['Receipt preview', 'Posted receipt', 'Stock overview', 'Cash checkout','Sales receipt','Return approval','Owner reports'].includes(name) && [360, 1440].includes(width)) {
            const screenshot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
            await writeFile(`${root}/screenshots/${name.toLowerCase().replaceAll(' ', '-')}-${width}.png`, Buffer.from(screenshot.data, 'base64'));
        }
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: true });
    for (const locale of ['am', 'om', 'en']) {
        await evaluate(`(()=>{localStorage.setItem('ethionext_locale','${locale}');window.dispatchEvent(new CustomEvent('ethionext:locale-change',{detail:{locale:'${locale}'}}));})()`);
        await waitFor(`document.documentElement.lang==='${locale}'`);
        assert.equal(await evaluate('/catalogui\\.|adminui\\.|retail\\.|authui\\.|inventory\\.|sell\\.[a-z]|pay\\.[a-z]/.test(document.body.innerText)'), false, `${name}: untranslated keys in ${locale}`);
    }
    screens.push(name);
}
async function api(path) { return evaluate(`fetch(${JSON.stringify(path)},{headers:{Accept:'application/json'}}).then(r=>r.status)`); }
async function jsonPost(path, payload) {
    return evaluate(`fetch(${JSON.stringify(path)}, {method:'POST',headers:{Accept:'application/json','Content-Type':'application/json','X-XSRF-TOKEN':decodeURIComponent(document.cookie.split('; ').find(c=>c.startsWith('XSRF-TOKEN=')).slice(11))},body:JSON.stringify(${JSON.stringify(payload)})}).then(r=>r.status)`);
}
async function login(email, password) {
    await navigate('/login', '[name=password]'); await fill('[name=email]', email); await fill('[name=password]', password); await submit('form'); await waitFor('location.pathname==="/shop"');
}
const passed = [];
const text = () => evaluate('document.body.innerText');
const add = name => click(`[aria-label="Add ${name}"]`);
const total = () => evaluate(`document.querySelector('[data-total]').textContent`);
const sellOff = () => evaluate(`document.querySelector('[data-sell]').disabled`);
const settled = value => waitFor(`document.querySelector('[data-total]')?.textContent === '${value} ETB' && !document.body.innerText.includes('Updating the total')`);
try {
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.clearBrowserCookies');
    await login('sell-owner@example.test', 'Sell-Owner-123');
    await navigate('/shop/sales/cash', 'main details');
    await evaluate(`document.querySelector('main details').open = true`);
    await fill('main details [name=name]', 'Counter'); await submit('main details form');
    await pause(1500);
    await send('Network.clearBrowserCookies');
    await login('sell-cashier@example.test', 'Sell-Cashier-123');
    await navigate('/shop', 'main [name=amount]');
    await screen('Start the day');
    await fill('main [name=amount]', '100'); await evaluate(`document.querySelector('main [name=amount]').form.requestSubmit()`);
    await waitFor(`document.body.innerText.includes('You sold today')`);
    await screen('Seller home');
    await navigate('/shop/sales', '[data-product]');

    // Three items: three tiles, Sell, Complete sale.
    let taps = 0;
    const tap = async selector => { await waitFor(`document.querySelector(${JSON.stringify(selector)} + ':not([disabled])')`); taps++; await click(selector); };
    await tap('[aria-label="Add Sell coffee"]'); await tap('[aria-label="Add Sell soap"]'); await tap('[aria-label="Add Sell tea"]');
    await settled('525.00');
    await tap('[data-sell]');
    await waitFor(`document.querySelector('[data-change]')?.textContent === '0.00 ETB'`);
    await screen('Payment');
    // A double tap on Complete sale records one sale.
    await tap('[data-complete]'); await evaluate(`document.querySelector('[data-complete]')?.click()`);
    await waitFor(`document.querySelector('[data-done]')`);
    assert.equal(taps, 5, 'a three-item sale takes five taps');
    assert.ok((await text()).includes('525.00 ETB'));
    const number = await evaluate(`[...document.querySelectorAll('[data-done] dd')].at(-1).textContent`);
    assert.match(number, /^\d\d-\d{4}$/);
    await screen('Finished');
    passed.push('three items sold in five taps, once');

    // The reply to a checkout is lost: the same sale is recovered, not sold again.
    await click('[data-new-sale]'); await waitFor(`document.querySelector('[data-product]')`);
    await add('Sell soap'); await settled('45.00'); await click('[data-sell]'); await waitFor(`document.querySelector('[data-complete]')`);
    await click('fieldset [aria-pressed="false"]');
    await evaluate(`(()=>{const real=window.fetch;window.fetch=async(path,options)=>{const response=await real(path,options);if(String(path).includes('/shop/sales/checkout')){window.fetch=real;throw new TypeError('lost');}return response;};})()`);
    await click('[data-complete]');
    await waitFor(`document.body.innerText.includes('Check if the sale was saved')`);
    await navigate('/shop/sales', '[data-complete]');
    await click('[data-complete]');
    await waitFor(`document.querySelector('[data-done]') && document.body.innerText.includes('Already saved')`);
    assert.equal(await evaluate(`[...document.querySelectorAll('[data-done] dd')].at(-1).textContent.slice(3)`), '0002');
    passed.push('a lost reply is recovered without a second sale');
    await click('[data-new-sale]'); await waitFor(`document.querySelector('[data-product]')`);
    assert.equal(await evaluate(`document.querySelectorAll('[data-qty]').length`), 0, 'the next sale starts empty');

    assert.ok((await text()).includes('40 kg in stock') && !(await text()).includes('40.000'), 'kilograms read without extra zeros');

    assert.ok((await text()).includes('1,250,000 ETB'), 'big prices are grouped');

    // Price replies are held back so that older ones arrive after newer ones.
    await evaluate(`(()=>{const real=window.fetch;window.held=[];window.hold=true;window.fetch=(path,options)=>{if(!String(path).includes('/shop/sales/quote')||!window.hold)return real(path,options);return new Promise((resolve,reject)=>window.held.push(()=>real(path,options).then(resolve,reject)));};})()`);
    await add('Sell coffee');
    await waitFor('window.held.length === 1');
    assert.equal(await sellOff(), true, 'Sell is off before any total has arrived');
    await add('Sell soap');
    await waitFor('window.held.length === 2');
    await evaluate('window.held[1]()'); await settled('465.00');
    assert.equal(await sellOff(), false);
    await evaluate('window.held[0]()'); await pause(600);
    assert.equal(await total(), '465.00 ETB', 'a late older reply is ignored');
    assert.equal(await sellOff(), false);
    passed.push('late older price replies are ignored');

    await add('Sell tea');
    await waitFor('window.held.length === 3');
    assert.equal(await sellOff(), true, 'Sell is off while the total belongs to the previous cart');
    assert.ok((await text()).includes('Updating the total'));
    assert.equal(await total(), '465.00 ETB', 'the last total stays visible while updating');
    await screen('Updating total');
    await evaluate('window.hold = false; window.held[2]()'); await settled('525.00');
    assert.equal(await sellOff(), false);
    passed.push('total marked as updating and Sell off until it matches');

    // Not enough stock shows on that item and keeps the cart and the total bar.
    await add('Sell pasta'); await add('Sell pasta'); await add('Sell pasta');
    await waitFor(`document.body.innerText.includes('Only 2 left')`);
    await settled('759.00');
    assert.equal(await sellOff(), true);
    assert.equal(await evaluate(`document.querySelectorAll('[data-qty]').length`), 4, 'the cart is kept');
    await screen('Not enough stock');
    await click('[aria-label="Take away Sell pasta"]');
    await settled('681.00');
    assert.equal(await sellOff(), false);
    passed.push('short stock is marked on the item');

    // Below cost: a seller is told to ask the owner and never sees what was paid.
    await add('Sell candle');
    await waitFor(`document.querySelector('[data-ask]')`);
    await settled('696.00');
    assert.equal(await sellOff(), true);
    assert.ok((await text()).includes('Ask the owner') && !(await text()).includes('40.00'));
    await screen('Ask the owner');
    await click('[aria-label="Take away Sell candle"]');
    await settled('681.00');
    assert.equal(await sellOff(), false);
    await add('Sell candle'); await settled('696.00');
    await click('[data-ask] [data-remove]'); await settled('681.00');
    assert.equal(await evaluate(`!!document.querySelector('[data-ask]')`), false);
    assert.equal(await sellOff(), false);
    passed.push('seller sees Ask the owner and no cost, and removes the item from the panel');

    // A lost network keeps the cart and offers to try again.
    await evaluate(`(()=>{const real=window.fetch;window.fetch=(path,options)=>String(path).includes('/shop/sales/quote')?Promise.reject(new TypeError('offline')):real(path,options);window.restore=()=>{window.fetch=real;};})()`);
    await add('Sell tea');
    await waitFor(`document.body.innerText.includes('Try again')`);
    assert.equal(await sellOff(), true);
    assert.ok((await text()).includes('No internet. Try again.') && !(await text()).includes('Check the entered values'));
    await evaluate('window.restore()');
    await evaluate(`[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Try again').click()`);
    await settled('741.00');
    passed.push('lost reply keeps the cart and can be tried again');

    // Kilograms: tapping adds a whole kilo, and the owner can type a part of one and change the price.
    await send('Network.clearBrowserCookies');
    await login('sell-owner@example.test', 'Sell-Owner-123');
    // The seller holds the only box, so the owner adds one where they stand.
    await navigate('/shop/sales', 'main [name=name]');
    assert.ok((await text()).includes('Every cash box is in use') && !(await text()).includes('Ask the owner'));
    assert.equal(await evaluate(`document.querySelector('main [name=name]').value`), 'Cash box 2');
    await screen('Add a cash box');
    await evaluate(`document.querySelector('main [name=name]').form.requestSubmit()`);
    await waitFor(`document.querySelector('main [name=amount]')`);
    await fill('main [name=amount]', '0'); await evaluate(`document.querySelector('main [name=amount]').form.requestSubmit()`);
    await waitFor(`document.querySelector('[data-product]')`);
    await add('Sell sugar'); await add('Sell sugar'); await settled('190.00');
    await click('[data-open-cart]');
    assert.ok(await evaluate(`document.querySelector('[data-line] input').getBoundingClientRect().height >= 44`), 'quantity box is at least 44px');
    const cartTotal = value => waitFor(`document.querySelector('[data-cart-total] strong')?.textContent === '${value} ETB' && !document.body.innerText.includes('Updating the total')`);
    await fill('[data-line] input[inputmode=decimal]', '.25'); await cartTotal('23.75');
    await click('[aria-label="Add Sell sugar"]'); await cartTotal('71.25');
    await evaluate(`document.querySelector('[data-line] details').open = true`);
    await fill('[data-line] details input', '100');
    await waitFor(`document.querySelector('[data-line] [role=alert]')`);
    assert.equal(await sellOff(), true, 'a changed price needs a reason');
    await fill('[data-line] details label:last-of-type input', 'Regular customer'); await cartTotal('75.00');
    await screen('Change price');
    passed.push('kg decimals and the owner price change');

    // Past sales: find one by its total, open its receipt and share it.
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: true });
    await navigate('/shop/sales/history', '[data-sale]');
    await screen('Past sales');
    await fill('main [name=amount]', '525'); await evaluate(`document.querySelector('main [name=amount]').form.requestSubmit()`);
    await waitFor(`location.search.includes('amount=525') && document.querySelectorAll('[data-sale]').length === 1`);
    await click('[data-sale] a'); await waitFor(`document.querySelector('#cash-receipt')`);
    const receipt = await evaluate(`document.querySelector('#cash-receipt').innerText`);
    for (const words of ['Z Sell screen counter', 'Sold by', '525.00 ETB', 'This is not a tax receipt']) assert.ok(receipt.includes(words), words);
    await evaluate(`window.shared = null; navigator.share = async data => { window.shared = data; }`);
    await screen('Receipt');
    if (await evaluate(`document.querySelector('[data-share]')?.textContent === 'Share'`)) {
        await click('[data-share]'); await waitFor('window.shared');
        assert.ok((await evaluate('window.shared.text')).includes('This is not a tax receipt'));
    }
    await evaluate(`window.print = () => { window.printed = true; }`); await click('[data-print]');
    assert.equal(await evaluate('window.printed'), true);
    passed.push('past sale found by total, receipt shown, shared and printed');

    // Every tab label stays on one line, on the narrowest phones and in the longest language.
    for (const width of [320, 360]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: true });
        for (const locale of ['om', 'am', 'en']) {
            await evaluate(`(()=>{localStorage.setItem('ethionext_locale','${locale}');window.dispatchEvent(new CustomEvent('ethionext:locale-change',{detail:{locale:'${locale}'}}));})()`);
            await waitFor(`document.documentElement.lang==='${locale}'`); await pause(100);
            const bad = await evaluate(`[...document.querySelector('nav.fixed').children].filter(tab => { const range = document.createRange(); range.selectNodeContents(tab.lastChild); const box = tab.getBoundingClientRect(); return range.getClientRects().length !== 1 || tab.scrollWidth > tab.clientWidth || box.right > innerWidth || box.left < 0; }).map(tab => tab.textContent)`);
            assert.deepEqual(bad, [], `tabs at ${width}px in ${locale}`);
        }
    }
    passed.push('tab labels stay on one line at 320 and 360');

    // Scanning. The pictures are real QR codes of the label address, played to the browser as a camera.
    const info = JSON.parse(await readFile(`${root}/sell-info.json`, 'utf8'));
    const label = (shop, product) => `https://shop.example.test/shops/${shop}/products/${product}`;
    const picture = async code => {
        const svg = renderToStaticMarkup(createElement(QRCodeSVG, { value: code, size: 400, marginSize: 4, xmlns: 'http://www.w3.org/2000/svg' }));
        const data = await evaluate(`new Promise(resolve => { const image = new Image(); image.onload = () => { const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480; const context = canvas.getContext('2d');
            context.fillStyle = 'white'; context.fillRect(0, 0, 640, 480); context.drawImage(image, 120, 40, 400, 400); const pixels = context.getImageData(0, 0, 640, 480).data; let text = '';
            for (let i = 0; i < pixels.length; i += 4) text += String.fromCharCode(pixels[i]); resolve(btoa(text)); }; image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(${JSON.stringify(svg)}); })`);
        return Buffer.from(data, 'base64');
    };
    // Frames at 10 a second, looping: the label for some frames, then an empty table.
    const camera = async (code, shown, away = 0) => {
        const colour = Buffer.alloc(640 * 480 / 2, 128), empty = Buffer.alloc(640 * 480, 255), seen = await picture(code);
        const frame = luma => Buffer.concat([Buffer.from('FRAME\n'), luma, colour]);
        await writeFile(`${root}/camera.y4m`, Buffer.concat([Buffer.from('YUV4MPEG2 W640 H480 F10:1 Ip A1:1 C420jpeg\n'), ...Array(shown).fill(frame(seen)), ...Array(away).fill(frame(empty))]));
    };
    const scanTotal = () => evaluate(`document.querySelector('[data-scan-total]').textContent`);
    const result = () => evaluate(`document.querySelector('[data-scan-result]')?.textContent || ''`);
    const openScan = async () => { await click('[data-open-scan]'); await waitFor(`document.querySelector('[data-scan]')`); };
    const closeScan = async () => { await click('[data-scan-close]'); await waitFor(`document.querySelector('[data-product]')`); await pause(300); };

    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: true });
    await evaluate(`Object.keys(localStorage).filter(key => key.startsWith('retail-cart:')).forEach(key => localStorage.removeItem(key))`);
    await navigate('/shop/sales', '[data-product]');
    await rm(`${root}/camera.y4m`, { force: true });
    await openScan();
    await waitFor(`document.querySelector('[data-scan="missing"]')`);
    assert.ok((await text()).includes('The camera cannot be opened'));
    await screen('No camera');
    await click('[data-type-instead]');
    await waitFor(`document.activeElement?.name === 'product_id_query'`);
    await fill('[name=product_id_query]', 'Sell tea');
    await waitFor(`document.querySelectorAll('[data-product]').length === 1`);
    await fill('[name=product_id_query]', '');
    passed.push('missing camera is explained and typed search works');

    await evaluate(`(()=>{window.realCamera=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('no','NotAllowedError'));})()`);
    await openScan();
    await waitFor(`document.querySelector('[data-scan="refused"]')`);
    assert.ok((await text()).includes('The camera is not allowed'));
    await screen('Camera refused');
    await closeScan();
    await evaluate('navigator.mediaDevices.getUserMedia = window.realCamera');
    passed.push('refused camera is explained');

    await camera(label(info.tenant, info.products['Sell coffee']), 45, 35);
    await openScan();
    await waitFor(`document.querySelector('[data-scan-total]')?.textContent === '420.00 ETB'`);
    assert.ok((await result()).includes('Sell coffee · 1'));
    await pause(2500);
    assert.equal(await scanTotal(), '420.00 ETB', 'a label held in view adds one item');
    await waitFor(`document.querySelector('[data-scan-total]').textContent === '840.00 ETB'`);
    passed.push('held label adds once, and again after it has been taken away');
    await screen('Scan QR');
    await closeScan();

    for (const [code, message, name] of [[label(999999, 1), 'This code is from another shop', 'Another shop'], ['https://example.test/menu', 'This code is not one of your products', 'Unknown code']]) {
        await evaluate(`Object.keys(localStorage).filter(key => key.startsWith('retail-cart:')).forEach(key => localStorage.removeItem(key))`); await navigate('/shop/sales', '[data-product]');
        await camera(code, 30);
        await openScan();
        await waitFor(`document.querySelector('[data-scan-result]')`);
        assert.ok((await result()).includes(message) && (await result()).includes('Nothing was added'), name);
        await pause(500);
        assert.equal(await scanTotal(), '0.00 ETB');
        await screen(name);
        await closeScan();
        assert.equal(await evaluate(`document.querySelectorAll('[data-qty]').length`), 0, `${name}: nothing in the cart`);
    }
    passed.push('another shop and unknown codes add nothing and say why');

    // Phase 3 closing checks. Each is recorded rather than thrown, so one run names every failure.
    const failed = [];
    const check = async (name, work) => { try { await work(); passed.push(name); } catch (error) { failed.push(name + ': ' + error.message.split('\n')[0].slice(0, 160)); } };
    // A photo requested the way any page requests it: not a page visit.
    const photo = () => evaluate(`new Promise(resolve => { const image = new Image(); image.onload = image.onerror = () => resolve(true); image.src = '/shop/products/${info.products['Sell tea']}/thumb?' + Math.random(); })`);
    const createNamed = async (label, name) => {
        await evaluate(`[...document.querySelectorAll('main button')].find(button => button.textContent.trim() === ${JSON.stringify(label)}).click()`);
        await fill('dialog[open] [name=name]', name); await evaluate(`document.querySelector('dialog[open] form').requestSubmit()`);
    };
    const locale = value => evaluate(`(()=>{localStorage.setItem('ethionext_locale','${value}');window.dispatchEvent(new CustomEvent('ethionext:locale-change',{detail:{locale:'${value}'}}));})()`);
    await evaluate(`Object.keys(localStorage).filter(key => key.startsWith('retail-cart:')).forEach(key => localStorage.removeItem(key))`); await rm(`${root}/camera.y4m`, { force: true });
    await locale('en');

    await check('duplicate category is reported on the categories page', async () => {
        await navigate('/shop/categories', 'main');
        await createNamed('Create category', 'Drinks'); await waitFor(`document.body.innerText.includes('Drinks') && !document.querySelector('dialog[open]')`);
        await navigate('/shop/categories', 'main'); await photo();
        await createNamed('Create category', 'Drinks'); await pause(1500);
        assert.equal(await evaluate('location.pathname'), '/shop/categories');
        assert.ok(await evaluate(`!!document.querySelector('[role=alert]')`), 'no message shown');
    });
    await check('signed in and moving inside the app, a refused form still stays on its page', async () => {
        await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
        await send('Network.clearBrowserCookies'); await login('sell-owner@example.test', 'Sell-Owner-123');
        await click('aside a[href$="/shop/categories"]'); await waitFor(`location.pathname === '/shop/categories' && document.querySelector('main h1')`);
        await photo();
        await createNamed('Create category', 'Drinks'); await pause(1500);
        await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: true });
        assert.equal(await evaluate('location.pathname'), '/shop/categories');
        assert.ok(await evaluate(`!!document.querySelector('[role=alert]')`), 'no message shown');
    });
    await check('a wrong past sales search is reported on the search page', async () => {
        await navigate('/shop/sales/history', 'main [name=amount]'); await photo();
        await fill('main [name=amount]', '525 birr'); await evaluate(`document.querySelector('main [name=amount]').form.requestSubmit()`); await pause(1500);
        assert.equal(await evaluate('location.pathname'), '/shop/sales/history');
        assert.ok(await evaluate(`!!document.querySelector('[role=alert]')`), 'no message shown');
    });
    await check('the receipt number stays on one line in Amharic', async () => {
        await navigate('/shop/sales/history', '[data-sale]'); await locale('am'); await pause(200);
        const lines = await evaluate(`[...document.querySelectorAll('[data-sale]')].map(row => { const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT); let node; while ((node = walker.nextNode())) { const at = node.textContent.indexOf(row.dataset.sale); if (at >= 0) { const range = document.createRange(); range.setStart(node, at); range.setEnd(node, at + row.dataset.sale.length); return range.getClientRects().length; } } return 0; })`);
        await locale('en');
        assert.deepEqual([...new Set(lines)], [1]);
    });
    await check('scanning a sold-out item adds nothing and says so', async () => {
        await navigate('/shop/sales', '[data-product]');
        await camera('SELL-EMPTY', 30); await openScan();
        await waitFor(`document.querySelector('[data-scan-result]')`);
        assert.ok((await result()).includes('Out of stock') && (await result()).includes('Nothing was added'), await result());
        await pause(500); assert.equal(await scanTotal(), '0.00 ETB');
        await closeScan(); assert.equal(await evaluate(`document.querySelectorAll('[data-qty]').length`), 0);
    });
    await check('a scan shows how many of the item are in the sale', async () => {
        await evaluate(`Object.keys(localStorage).filter(key => key.startsWith('retail-cart:')).forEach(key => localStorage.removeItem(key))`); await navigate('/shop/sales', '[data-product]');
        await add('Sell tea'); await add('Sell tea');
        await camera(label(info.tenant, info.products['Sell tea']), 30); await openScan();
        await waitFor(`document.querySelector('[data-scan-result]')`);
        assert.ok((await result()).includes('Sell tea · 3'), await result());
        await closeScan();
    });
    await check('a receipt with tax added shows lines before tax, then subtotal, tax and total', async () => {
        await evaluate(`Object.keys(localStorage).filter(key => key.startsWith('retail-cart:')).forEach(key => localStorage.removeItem(key))`);
        await navigate('/shop/settings', '[name=tax_mode]');
        await evaluate(`(()=>{const select=document.querySelector('[name=tax_mode]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,'vat_15');select.dispatchEvent(new Event('change',{bubbles:true}));})()`);
        await evaluate(`[...document.querySelectorAll('[name=tax_inclusive]')].forEach(input => { if (input.type === 'checkbox' && input.checked) input.click(); if (input.type === 'radio' && input.value === '0') input.click(); })`);
        await evaluate(`document.querySelector('[name=tax_mode]').form.requestSubmit()`); await pause(1500);
        await navigate('/shop/sales', '[data-product]');
        await add('Sell soap'); await settled('51.75'); await click('[data-sell]');
        await waitFor(`document.querySelector('[data-complete]:not([disabled])')`); await click('[data-complete]');
        await waitFor(`document.querySelector('[data-done]')`); await click('[data-receipt]'); await waitFor(`document.querySelector('#cash-receipt')`);
        const receipt = (await evaluate(`document.querySelector('#cash-receipt').innerText`)).replace(/\s+/g, ' ');
        assert.match(receipt, /Sell soap 1 pcs × 45\.00 45\.00 .*Subtotal 45\.00 ETB Tax 15%, added 6\.75 ETB Total 51\.75 ETB/);
        await evaluate(`window.shared = null; navigator.share = async data => { window.shared = data; }; navigator.clipboard.writeText = async text => { window.shared = { text }; };`);
        await click('[data-share]'); await waitFor('window.shared');
        assert.match((await evaluate('window.shared.text')).replace(/\s+/g, ' '), /45\.00 Subtotal: 45\.00 ETB Tax 15%, added: 6\.75 ETB Total: 51\.75 ETB/);
        await screen('Receipt with tax added');
    });
    assert.deepEqual(failed, []);

    // telebirr and bank: a photo of the customer's screen, and every way of not getting one.
    await evaluate(`Object.keys(localStorage).filter(key => key.startsWith('retail-cart:')).forEach(key => localStorage.removeItem(key))`);
    await locale('en');
    const picturePath = `${root}/payment.jpg`, brokenPath = `${root}/broken-payment.jpg`;
    execFileSync(imageTool, ['-size', '900x1600', 'xc:#2e7d46', picturePath]);
    await writeFile(brokenPath, 'not a picture');
    const startSale = async (name, method) => {
        await navigate('/shop/sales', '[data-product]'); await add(name);
        await waitFor(`document.querySelector('[data-sell]:not([disabled])')`); await click('[data-sell]');
        await waitFor(`document.querySelector('[data-method="cash"][aria-pressed="true"]')`);
        await click(`[data-method="${method}"]`); await waitFor(`document.querySelector('[name=payment_photo]')`);
        assert.equal(await evaluate(`!!document.querySelector('[data-change]')`), false, 'no change for telebirr or bank');
    };
    const completeText = () => evaluate(`document.querySelector('[data-complete]').textContent`);
    const finish = async () => { await click('[data-complete]'); await waitFor(`document.querySelector('[data-done]')`); };
    const doneText = () => evaluate(`document.querySelector('[data-done]').innerText`);
    const next = async () => { await click('[data-new-sale]'); await waitFor(`document.querySelector('[data-product]')`); };

    await startSale('Sell soap', 'telebirr');
    assert.equal(await completeText(), 'Save without photo');
    await attach('[name=payment_photo]', picturePath);
    await waitFor(`document.querySelector('[data-preview]')?.naturalWidth > 0`);
    assert.equal(await completeText(), 'Complete sale');
    assert.ok((await text()).includes('Take again'));
    await screen('Pay by telebirr');
    await fill('[name=phone]', '0911000000');
    await finish();
    assert.ok((await doneText()).includes('telebirr') && (await doneText()).includes('Saved'));
    await screen('telebirr finished');
    await next();
    passed.push('telebirr sale with a previewed photo');

    await startSale('Sell tea', 'bank');
    await attach('[name=payment_photo]', brokenPath);
    await waitFor(`document.body.innerText.includes('could not be read')`);
    assert.equal(await completeText(), 'Save without photo');
    await screen('Photo unreadable');
    await finish();
    assert.ok((await doneText()).includes('No photo'));
    await attach('[name=payment_photo]', picturePath);
    await waitFor(`document.querySelector('[data-done]').innerText.includes('Saved')`);
    await next();
    passed.push('unreadable photo: saved as No photo, added afterwards');

    await startSale('Sell tea', 'telebirr');
    await attach('[name=payment_photo]', picturePath);
    await waitFor(`document.querySelector('[data-preview]')`);
    await evaluate(`(()=>{const real=window.fetch;window.fetch=(path,options)=>String(path).endsWith('/photo')?Promise.reject(new TypeError('offline')):real(path,options);})()`);
    await finish();
    assert.ok((await doneText()).includes('but the photo was not') && (await doneText()).includes('No photo'));
    await screen('Photo not sent');
    passed.push('photo that will not send never loses the sale');

    // Check the money.
    await navigate('/shop/payments', '[data-payment]');
    await screen('Check the money');
    const rows = () => evaluate(`[...document.querySelectorAll('[data-payment]')].map(row => row.innerText)`);
    assert.equal((await rows()).filter(row => row.includes('No photo')).length, 1);
    const openRow = async words => { await navigate('/shop/payments', '[data-payment]'); await evaluate(`[...document.querySelectorAll('[data-payment]')].find(row => row.innerText.includes(${JSON.stringify(words)})).querySelector('a').click()`); await waitFor(`location.pathname.startsWith('/shop/payments/')`); };
    const press = label => evaluate(`[...document.querySelectorAll('main button')].find(button => button.textContent.trim() === ${JSON.stringify(label)}).click()`);
    await openRow('Sell soap');
    await waitFor(`document.querySelector('[data-payment-photo]')?.naturalWidth > 0`);
    await screen('Payment photo');
    await press('Yes, it arrived');
    await waitFor(`document.querySelector('main').innerText.includes('Arrived') && !document.body.innerText.includes('Yes, it arrived')`);
    await openRow('No photo');
    await press('No, a problem');
    await waitFor(`document.querySelector('[data-outcome="paid"]')`);
    await screen('Money did not arrive');
    await click('[data-outcome="paid"]'); await click('[data-method="cash"]');
    await evaluate(`(()=>{const select=document.querySelector('main select'); if (select) select.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await press('Done');
    await waitFor(`document.querySelector('main').innerText.includes('Arrived')`);
    passed.push('money checked: arrived, and a problem paid again in cash');

    await navigate('/shop/payments', '[data-payment]');
    await evaluate(`[...document.querySelectorAll('[data-payment]')].find(row => row.innerText.includes('Sell soap') && row.innerText.includes('Arrived')).querySelector('a').click()`);
    await waitFor(`document.querySelector('[data-undo]')`);
    await click('[data-undo]');
    await screen('Undo an answer');
    await press('Yes, send it back to check');
    await waitFor(`[...document.querySelectorAll('main button')].some(button => button.textContent.trim() === 'Yes, it arrived')`);
    const history = await evaluate(`document.querySelector('[data-history]').innerText`);
    assert.ok(history.includes('Marked as arrived') && history.includes('“Arrived” undone'), history);
    passed.push('owner undoes a wrong Arrived and both stay in the history');

    await navigate('/shop/sales/history', '[data-sale]');
    await click('[data-filter="telebirr"]');
    await waitFor(`location.search.includes('method=telebirr') && [...document.querySelectorAll('[data-sale]')].every(row => row.innerText.includes('telebirr'))`);
    await screen('Past sales by payment');
    await navigate('/shop/sales/cash', 'main details');
    await evaluate(`[...document.querySelectorAll('main details')].forEach(box => box.open = true)`);
    const expected = await evaluate(`document.querySelector('[data-sum="expected"]').lastElementChild.textContent.replace(' ETB', '')`);
    await evaluate(`(()=>{const form=[...document.querySelectorAll('main form')].find(item => item.querySelector('button').textContent === 'Close cash box'); form.querySelector('[name=amount]').id='counted';})()`);
    await fill('#counted', expected.replaceAll(',', ''));
    await waitFor(`document.querySelector('[data-difference]')?.textContent === 'It matches'`);
    await screen('Close cash box');
    await navigate('/shop/money', 'main [name=amount]');
    await screen('Money out form');
    passed.push('payment filter, closing sum and money out fit at 360');

    assert.deepEqual(exceptions, []);
    console.log(JSON.stringify({ passed, screens, javascriptExceptions: exceptions }, null, 2));
} finally {
    socket.close();
    await (await fetch(`${endpoint}/json/close/${target.id}`)).text();
}
