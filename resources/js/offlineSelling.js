/*
 * The OFFLINE_SELLING setting, as the server sends it when the app starts. Only an explicit "no" switches it off,
 * so an offline screen kept from before this setting still works where selling without internet is on.
 */
let on = true;

export const setOfflineSelling = value => { on = value !== false; };
export const offlineSelling = () => on;
/** What the Sell screen says when the server cannot be reached. */
export const noInternet = () => (on ? 'sell.offline' : 'sell.no_internet');

/**
 * Takes selling without internet off a phone that already has it: the worker, its files and the price list.
 * Sales still waiting to be sent are left where they are; nothing a customer paid is thrown away.
 */
export async function removeOfflineSelling(forgetPriceLists) {
    if ('serviceWorker' in navigator) {
        // Only the offline worker goes. The one that shows messages stays.
        for (const registration of await navigator.serviceWorker.getRegistrations()) {
            const script = (registration.active || registration.waiting || registration.installing)?.scriptURL;
            if (script && new URL(script).pathname === '/sw.js') await registration.unregister();
        }
    }
    if ('caches' in window) {
        for (const name of await caches.keys()) {
            if (name.startsWith('ethionext-shell')) await caches.delete(name);
        }
    }
    await forgetPriceLists();
}
