import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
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
        await evaluate(`(()=>{const select=document.querySelector('header select');select.value='${locale}';select.dispatchEvent(new Event('change',{bubbles:true}));})()`);
        await waitFor(`document.documentElement.lang==='${locale}'`);
        assert.equal(await evaluate('/catalogui\\.|adminui\\.|retail\\.|authui\\.|inventory\\.|sell\\.[a-z]/.test(document.body.innerText)'), false, `${name}: untranslated keys in ${locale}`);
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
const info = JSON.parse(await readFile(`${root}/phase2-info.json`, 'utf8'));
const passed = [];
const text = () => evaluate('document.body.innerText');
const clickText = label => evaluate(`[...document.querySelectorAll('button,a')].find(element=>element.textContent.trim()===${JSON.stringify(label)}).click()`);
const scan = async code => {
    await fill('[name=product_id_query]', code);
    await evaluate(`document.querySelector('[name=product_id_query]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
};
try {
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.clearBrowserCookies');
    await login('phase2-owner@example.test', 'Phase2-Owner-123');

    // Open a cash box, then scan the same item twice without waiting in between.
    await navigate('/shop/sales', 'main');
    await evaluate(`document.querySelector('main details').open = true`);
    await fill('main details [name=name]', 'Front'); await submit('main details form');
    await waitFor(`document.querySelector('[name=till]')`);
    await fill('main [name=amount]', '100'); await evaluate(`document.querySelector('[name=till]').form.requestSubmit()`);
    await waitFor(`document.querySelector('[name=product_id_query]')`);
    await scan('P2-SUGAR-CODE'); await scan('P2-SUGAR-CODE');
    const quantity = `document.querySelector('[data-qty]')?.lastChild.textContent`;
    await waitFor(`${quantity} === '2'`);
    await scan('P2-SUGAR-CODE'); await waitFor(`${quantity} === '3'`);
    assert.equal(await evaluate(`document.querySelectorAll('[data-qty]').length`), 1);
    passed.push('same item counts 3 after three scans');

    // Below cost: both numbers, then Sell anyway.
    await waitFor(`document.querySelector('[data-sell]:not([disabled])')`);
    await click('[data-sell]');
    await waitFor(`document.body.innerText.includes('Sell anyway')`);
    let body = await text();
    assert.ok(body.includes('90.00 ETB') && body.includes('120.00 ETB'), 'price and cost are shown');
    await screen('Below cost warning');
    await clickText('Sell anyway');
    await waitFor(`!document.body.innerText.includes('Sell anyway') && document.querySelector('[data-sell]:not([disabled])')`);
    await click('[data-sell]');
    await waitFor(`document.querySelector('#cash-tender')`);
    passed.push('owner sees both numbers and sells anyway');

    // Photos: a 12-megapixel camera photo, a transparent picture and a file that is not a picture.
    const photo = `${root}/camera.jpg`;
    execFileSync('magick', ['-size', '2000x3000', 'xc:red', '-size', '2000x3000', 'xc:blue', '+append', photo]);
    const jpeg = await readFile(photo);
    // EXIF orientation 6: the camera was held upright, so the picture must be turned a quarter clockwise.
    const exif = Buffer.from('ffe100224578696600004d4d002a00000008000101120003000000010006000000000000', 'hex');
    await writeFile(photo, Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]));
    execFileSync('magick', ['-size', '100x100', 'xc:none', `PNG32:${root}/clear.png`]);
    await writeFile(`${root}/broken.jpg`, 'this is not a picture');
    const upload = async file => {
        await navigate(`/shop/products/${info.product}`, '[name=image]');
        await attach('[name=image]', file);
        await waitFor(`document.querySelector('form:has([name=image]) button:not([type=button])')`);
        const before = await evaluate(`document.querySelector('main img')?.src || ''`);
        await submit('form:has([name=image])');
        try { await waitFor(`(document.querySelector('main img')?.src || '') !== ${JSON.stringify(before)} && document.querySelector('main img')?.naturalWidth > 0`); }
        catch (error) { console.log(await evaluate('document.querySelector("main").innerText')); throw error; }
    };
    const stored = () => evaluate(`(()=>{const image=document.querySelector('main img');const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;const context=canvas.getContext('2d');context.drawImage(image,0,0);const at=(x,y)=>Array.from(context.getImageData(x,y,1,1).data);return {width:canvas.width,height:canvas.height,top:at(canvas.width>>1,10),bottom:at(canvas.width>>1,canvas.height-10)};})()`);
    await upload(photo);
    let picture = await stored();
    assert.deepEqual([picture.width, picture.height], [1200, 1600], 'turned upright and made smaller');
    assert.ok(picture.top[0] > 200 && picture.top[2] < 60 && picture.bottom[2] > 200 && picture.bottom[0] < 60, 'the right way up');
    passed.push('12-megapixel photo accepted and kept upright');
    await upload(`${root}/clear.png`);
    picture = await stored();
    assert.ok(picture.top.every(channel => channel > 250), 'transparent areas become white');
    passed.push('transparent areas are white');
    await navigate(`/shop/products/${info.product}`, '[name=image]');
    await attach('[name=image]', `${root}/broken.jpg`);
    await waitFor(`document.body.innerText.includes('cannot read that file')`);
    assert.equal(await evaluate(`!!document.querySelector('form:has([name=image]) button:not([type=button])')`), false);
    await screen('Unreadable photo');
    passed.push('unreadable file shows a clear message');

    // Stock correction: a sale made while the page is open refuses the save and shows the new number.
    await navigate('/shop/sales', 'main');
    const session = await evaluate(`JSON.parse(document.querySelector('script[data-page]').textContent).props.session`);
    await navigate(`/shop/products/${info.product}`, 'main h2');
    await clickText('Correct stock');
    await waitFor(`document.querySelector('[name=count]')`);
    await evaluate(`(async()=>{const post=async(path,body)=>{const response=await fetch(path,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json','X-XSRF-TOKEN':decodeURIComponent(document.cookie.split('; ').find(c=>c.startsWith('XSRF-TOKEN=')).slice(11))},body:JSON.stringify(body)});if(!response.ok)throw new Error(path+' '+response.status);return response.json();};const cart={session:${session},lines:[{product_id:${info.product},quantity:'1',unit:'pcs',below_cost:true}]};const quote=await post('/shop/sales/quote',cart);await post('/shop/sales/checkout',{...cart,token:quote.token,tender:'100',operation_key:crypto.randomUUID()});})()`);
    const answer = async count => {
        await fill('[name=count]', count);
        await click('[data-reason=broken]');
        await clickText('Save new number');
    };
    await answer('7');
    await waitFor(`document.querySelector('[role=alert]')?.textContent.includes('Count again. The app says 9')`);
    assert.equal(await evaluate(`document.querySelector('[name=count]').value`), '', 'must count again');
    await screen('Stock changed');
    await click('[aria-label="One less"]');
    assert.equal(await evaluate(`document.querySelector('[name=count]').value`), '8');
    await click('[data-reason=broken]');
    assert.ok((await text()).includes('Stock changes from 9 to 8'));
    await clickText('Save new number');
    await waitFor(`location.pathname === '/shop/inventory/${info.product}'`);
    passed.push('correction refused after a sale, then saved after counting again');

    // Settings: turn tax on, choose a shop type, and see both kept after a reload.
    const choose = (name, value) => evaluate(`(()=>{const input=document.querySelector('[name=${name}]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(input,'${value}');input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await navigate('/shop/settings', '[name=tax_mode]');
    await choose('tax_mode', 'vat_15');
    await choose('category', 'grocery');
    await waitFor(`document.body.innerText.includes('the customer pays 115 ETB')`);
    await screen('Shop settings');
    await submit('form:has([name=tax_mode])');
    await waitFor(`document.querySelector('[role=status]')?.textContent.length > 0 && !document.querySelector('form:has([name=tax_mode]) button[disabled]')`);
    await pause(500);
    await navigate('/shop/settings', '[name=tax_mode]');
    assert.deepEqual(await evaluate(`[document.querySelector('[name=tax_mode]').value, document.querySelector('[name=category]').value]`), ['vat_15', 'grocery']);
    passed.push('tax and shop type saved from the settings screen');

    assert.deepEqual(exceptions, []);
    console.log(JSON.stringify({ passed, screens, javascriptExceptions: exceptions }, null, 2));
} finally {
    socket.close();
    await (await fetch(`${endpoint}/json/close/${target.id}`)).text();
}
