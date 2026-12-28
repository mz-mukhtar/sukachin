import '../css/app.css';
import './uuid';
import { createRoot } from 'react-dom/client';
import { createInertiaApp, router } from '@inertiajs/react';
import { captureRecoveryLink } from './recoveryLink';
import { setOwner } from './offlineStore';
import { startSending } from './offlineQueue';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';

captureRecoveryLink();

const configuredName = import.meta.env.VITE_APP_NAME;
const appName = configuredName && configuredName !== 'Laravel' ? configuredName : 'EthioNext Shop';

createInertiaApp({
    title: (title) => (title && title !== appName ? `${title} - ${appName}` : appName),
    resolve: (name) => resolvePageComponent(`./Pages/${name}.jsx`, import.meta.glob('./Pages/**/*.jsx')),
    setup({ el, App, props }) {
        // Whose phone this is now, before anything reads or sends waiting sales.
        const signedIn = key => setOwner(key).catch(() => {});
        signedIn(props.initialPage.props.offlineOwner).finally(startSending);
        router.on('navigate', event => signedIn(event.detail.page.props.offlineOwner));
        createRoot(el).render(<App {...props} />);
    },
});

// The installable app: keeps the selling screen on the phone for when there is no internet.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then(registration => registration.active?.postMessage('refresh'))
        .catch(() => {}));
}
