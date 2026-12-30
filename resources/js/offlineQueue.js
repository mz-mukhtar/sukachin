/*
 * Sends the sales saved on the phone. Each keeps one operation key from the moment its cart was made, so a
 * repeated send, a lost reply or a second open tab can never record it twice.
 */
import { useEffect, useState } from 'react';
import { send, uploadPhoto } from './Components/Retail';
import { offlineSelling } from './offlineSelling';
import { getPack, markSent, owner, putPack, putSale, removeSale, waiting } from './offlineStore';

export const CHANGED = 'ethionext-queue';
const announce = () => window.dispatchEvent(new CustomEvent(CHANGED));
let busy = false;

export async function saveSale(sale) {
    await putSale(sale);
    announce();
}

/** Fetches this person's prices and stock again, so the phone can sell from them if the internet goes. */
export async function refreshPack() {
    if (!offlineSelling()) return;
    try {
        const pack = await send('/shop/offline/pack', undefined, 'GET');
        if (pack.owner === owner()) await keep(pack);
    } catch { /* No open box, or no internet: the list already kept stays. */ }
}

/*
 * Saves the price list with its small pictures, filed with this person's list and nowhere shared.
 * A picture already kept is not fetched again; a new photo has a new address.
 */
async function keep(pack) {
    const kept = (await getPack(pack.owner))?.pictures || {};
    const wanted = pack.products.map(product => product.image).filter(Boolean);
    pack.pictures = Object.fromEntries(wanted.filter(url => kept[url]).map(url => [url, kept[url]]));
    await putPack(pack);
    const missing = wanted.filter(url => !pack.pictures[url]);
    for (let start = 0; start < missing.length; start += 4) {
        await Promise.all(missing.slice(start, start + 4).map(async url => {
            const response = await fetch(url).catch(() => null);
            if (response?.ok && response.headers.get('Content-Type')?.startsWith('image/')) pack.pictures[url] = await response.blob();
        }));
        // Unless someone else has signed in on this phone meanwhile.
        if (pack.owner !== owner()) return;
        await putPack(pack);
    }
}

/** Whether the server itself answers. A phone can be "online" on Wi-Fi that reaches nothing. */
export async function serverAnswers() {
    if (!navigator.onLine) return false;
    try {
        return (await fetch('/ping', { cache: 'no-store', signal: AbortSignal.timeout(5000) })).status === 204;
    } catch {
        return false;
    }
}

async function deliver(sale) {
    if (!sale.sent) {
        const result = await send('/shop/offline/sales', sale.payload);
        // Kept as sent before the photo goes, so a failure here cannot send the sale again.
        sale.sent = { id: result.id, number: result.number };
        sale.error = null;
        await markSent(sale);
    }
    if (sale.photo) {
        try {
            await uploadPhoto(sale.sent.id, sale.photo, sale.photoKey);
        } catch (error) {
            // No answer: try again later. A refusal: the sale is in, and shows as "No photo".
            if (error.offline) throw error;
        }
    }
    await removeSale(sale.key);
}

async function sendAll() {
    const who = owner();
    if (!who) return;
    let delivered = false;
    for (const sale of await waiting(who)) {
        try {
            await deliver(sale);
            delivered = true;
        } catch (error) {
            const signIn = error.status === 401 || error.status === 419;
            await putSale({ ...sale, error: signIn ? 'pay.sign_in_to_send' : error.status ? error.message : null });
            // Without internet or a sign-in, the rest would fail the same way.
            if (!error.status || signIn) break;
        }
        announce();
    }
    // The true numbers, when the box is still open to ask for them.
    if (delivered) await refreshPack();
    announce();
}

/** One sender at a time, across every open tab. */
export async function sendWaiting() {
    if (!offlineSelling() || busy || !navigator.onLine) return;
    busy = true;
    try {
        if (navigator.locks) await navigator.locks.request('ethionext-send', { ifAvailable: true }, lock => (lock ? sendAll() : null));
        else await sendAll();
    } finally {
        busy = false;
    }
}

/** Sends on start, when the internet returns, when the app is opened again (also on iPhone) and now and then. */
export function startSending() {
    window.addEventListener('online', sendWaiting);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sendWaiting(); });
    setInterval(async () => { if (owner() && (await waiting(owner())).length) sendWaiting(); }, 15000);
    sendWaiting();
}

/** The sales of the signed-in person that are still only on this phone. */
export function useWaiting() {
    const [sales, setSales] = useState([]);
    useEffect(() => {
        const read = () => (owner() ? waiting(owner()).then(setSales).catch(() => {}) : setSales([]));
        read();
        window.addEventListener(CHANGED, read);
        window.addEventListener('storage', read);

        return () => { window.removeEventListener(CHANGED, read); window.removeEventListener('storage', read); };
    }, []);

    // With selling without internet switched off there is nothing to show or to hold anyone back for.
    return offlineSelling() ? sales : [];
}
