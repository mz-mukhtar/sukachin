/**
 * Messages on this phone. They have a worker of their own, apart from the offline one: it lives under /messages/ so
 * the two never replace each other, and it keeps nothing.
 */
const SCOPE = '/messages/';

export const possible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** An iPhone or iPad only offers messages to a page that was added to the Home Screen. */
export const needsHomeScreen = () => (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1))
    && !(window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches);

async function registration() {
    return await navigator.serviceWorker.getRegistration(SCOPE) || await navigator.serviceWorker.register('/messages-sw.js', { scope: SCOPE });
}

async function ready(worker) {
    const installing = worker.installing || worker.waiting;
    if (worker.active || !installing) return worker;
    await new Promise(resolve => installing.addEventListener('statechange', () => installing.state === 'activated' && resolve()));

    return worker;
}

export async function current() {
    if (!possible()) return null;
    const worker = await navigator.serviceWorker.getRegistration(SCOPE);

    return worker ? worker.pushManager.getSubscription() : null;
}

const bytes = key => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (key.length % 4)) % 4)), letter => letter.charCodeAt(0));

/** Call only from a tap: the phone then asks whether to allow messages. */
export async function turnOn(publicKey) {
    if (await Notification.requestPermission() !== 'granted') return null;
    const worker = await ready(await registration());

    return await worker.pushManager.getSubscription() || worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
}

export async function turnOff() {
    const subscription = await current();
    if (subscription) await subscription.unsubscribe();

    return subscription?.endpoint ?? null;
}
