/* Shows the shop's messages and opens the page one is about. It stores nothing and touches no page or request. */
self.addEventListener('push', event => {
    let message = {};
    try { message = event.data?.json() ?? {}; } catch { message = {}; }
    event.waitUntil(self.registration.showNotification(message.title || 'EthioNext Shop', { body: message.body || '', icon: '/icons/icon-192.png', data: { url: message.url || '/shop' } }));
});

self.addEventListener('notificationclick', event => {
    event.notification.close();
    // Only ever a page of this site.
    const target = new URL(event.notification.data?.url || '/shop', self.location.origin);
    if (target.origin !== self.location.origin) return;
    event.waitUntil(self.clients.openWindow(target.href));
});

self.addEventListener('install', () => self.skipWaiting());
