/*
 * What the phone keeps for selling without internet: the price list of the person signed in, and the sales
 * waiting to be sent. Everything is filed under "shop-user", so one person never sees another's.
 */
const OWNER = 'ethionext-owner';

function database() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('ethionext', 1);
        // Upgrades may only add: waiting sales must survive every new version of the app.
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains('packs')) db.createObjectStore('packs', { keyPath: 'owner' });
            if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'key' });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function run(store, mode, work) {
    const db = await database();
    try {
        return await new Promise((resolve, reject) => {
            const transaction = db.transaction(store, mode);
            const request = work(transaction.objectStore(store));
            transaction.oncomplete = () => resolve(request?.result);
            transaction.onerror = transaction.onabort = () => reject(transaction.error);
        });
    } finally {
        db.close();
    }
}

export const owner = () => localStorage.getItem(OWNER);
export const getPack = key => run('packs', 'readonly', store => store.get(key));
export const putPack = pack => {
    // Ask the browser not to throw this away when the phone runs short of space.
    navigator.storage?.persist?.().catch(() => {});

    return run('packs', 'readwrite', store => store.put(pack));
};
export const waiting = async key => ((await run('queue', 'readonly', store => store.getAll())) || []).filter(sale => sale.owner === key).sort((a, b) => a.savedAt.localeCompare(b.savedAt));
export const putSale = sale => run('queue', 'readwrite', store => store.put(sale));
/**
 * Marks a saved sale as accepted by the server and takes its quantities off the kept price list, in one step,
 * so the shelf on screen never climbs back before a new list arrives.
 */
export async function markSent(sale) {
    const db = await database();
    try {
        await new Promise((resolve, reject) => {
            const transaction = db.transaction(['packs', 'queue'], 'readwrite');
            const packs = transaction.objectStore('packs');
            const request = packs.get(sale.owner);
            request.onsuccess = () => {
                const pack = request.result;
                if (pack) {
                    for (const line of sale.payload.lines) {
                        const product = pack.products.find(item => item.id === line.product_id);
                        if (product) product.stock = String(Math.max(0, Math.round(Number(product.stock) * 1000) - Math.round(Number(line.quantity) * 1000)) / 1000);
                    }
                    packs.put(pack);
                }
                transaction.objectStore('queue').put(sale);
            };
            transaction.oncomplete = resolve;
            transaction.onerror = transaction.onabort = () => reject(transaction.error);
        });
    } finally {
        db.close();
    }
}
export const removeSale = key => run('queue', 'readwrite', store => store.delete(key));

/** Every price list leaves the phone. Waiting sales are not touched, and a phone that kept nothing gets no storage made. */
export async function forgetPriceLists() {
    if (indexedDB.databases && !(await indexedDB.databases()).some(db => db.name === 'ethionext')) return;
    await run('packs', 'readwrite', store => store.clear());
}

/** The person signed in on this phone. Another person's price list is dropped; their waiting sales are kept. */
export async function setOwner(key) {
    if (!key || key === owner()) return;
    localStorage.setItem(OWNER, key);
    const packs = (await run('packs', 'readonly', store => store.getAllKeys())) || [];
    for (const other of packs.filter(item => item !== key)) await run('packs', 'readwrite', store => store.delete(other));
}

/** On signing out: the price list and unfinished sales leave the phone. */
export async function forgetOwner() {
    const key = owner();
    localStorage.removeItem(OWNER);
    Object.keys(localStorage).filter(name => name.startsWith('retail-cart:')).forEach(name => localStorage.removeItem(name));
    if (key) await run('packs', 'readwrite', store => store.delete(key));
}
