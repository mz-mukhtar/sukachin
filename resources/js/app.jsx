import { BRAND } from './brand';
import '../css/app.css';
import './uuid';
import { createRoot } from 'react-dom/client';
import { createInertiaApp, router } from '@inertiajs/react';
import { captureRecoveryLink } from './recoveryLink';
import { forgetPriceLists, setOwner } from './offlineStore';
import { startSending } from './offlineQueue';
import { offlineSelling, removeOfflineSelling, setOfflineSelling } from './offlineSelling';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';

captureRecoveryLink();

const configuredName = import.meta.env.VITE_APP_NAME;
const appName = configuredName && configuredName !== 'Laravel' ? configuredName : BRAND;

createInertiaApp({
    title: (title) => (title && title !== appName ? `${title} - ${appName}` : appName),
    resolve: (name) => resolvePageComponent(`./Pages/${name}.jsx`, import.meta.glob('./Pages/**/*.jsx')),
    defaults: {
        // Moving to another screen cross-fades it while the bars around it stay still. Sending a form does not.
        visitOptions: (href, options) => ({ ...options, viewTransition: options.viewTransition ?? ((options.method ?? 'get') === 'get' && !options.only?.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) }),
    },
    setup({ el, App, props }) {
        setOfflineSelling(props.initialPage.props.offlineSelling);
        if (offlineSelling()) {
            // Whose phone this is now, before anything reads or sends waiting sales.
            const signedIn = key => setOwner(key).catch(() => {});
            signedIn(props.initialPage.props.offlineOwner).finally(startSending);
            router.on('navigate', event => signedIn(event.detail.page.props.offlineOwner));
            keepSellingScreen();
        } else {
            removeOfflineSelling(forgetPriceLists).catch(() => {});
        }
        createRoot(el).render(<App {...props} />);
    },
});

// Keeps the selling screen on the phone for when there is no internet. Adding the app to the home screen needs
// only the manifest, so that works with or without this.
function keepSellingScreen() {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
    const register = () => navigator.serviceWorker.register('/sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then(registration => registration.active?.postMessage('refresh'))
        .catch(() => {});
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register);
}
