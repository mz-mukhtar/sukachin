/*
 * Sends the sales saved on the phone. Each keeps one operation key from the moment its cart was made, so a
 * repeated send, a lost reply or a second open tab can never record it twice.
 */
import { useEffect, useState } from 'react';
import { send, uploadPhoto } from './Components/Retail';
import { getPack, owner, putPack, putSale, removeSale, waiting } from './offlineStore';

const CHANGED = 'ethionext-queue';
const announce = () => window.dispatchEvent(new CustomEvent(CHANGED));
let busy = false;

export async function saveSale(sale) {
    await putSale(sale);
    announce();
}

/** Fetches this person's prices and stock again, so the phone can sell from them if the internet goes. */
export async function refreshPack() {
    try {
        const pack = await send('/shop/offline/pack', undefined, 'GET');
        if (pack.owner === owner()) await putPack(pack);
    } catch { /* No open box, or no internet: the list already kept stays. */ }
}

async function deliver(sale) {
    if (!sale.sent) {
        const result = await send('/shop/offline/sales', sale.payload);
        // Kept as sent before the photo goes, so a failure here cannot send the sale again.
        sale.sent = { id: result.id, number: result.number };
        sale.error = null;
        await putSale(sale);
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
    for (const sale of await waiting(who)) {
        try {
            await deliver(sale);
        } catch (error) {
            const signIn = error.status === 401 || error.status === 419;
            await putSale({ ...sale, error: signIn ? 'pay.sign_in_to_send' : error.status ? error.message : null });
            // Without internet or a sign-in, the rest would fail the same way.
            if (!error.status || signIn) break;
        }
        announce();
    }
    announce();
}

/** One sender at a time, across every open tab. */
export async function sendWaiting() {
    if (busy || !navigator.onLine) return;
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

    return sales;
}
