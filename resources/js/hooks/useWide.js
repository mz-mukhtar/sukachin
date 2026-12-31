import { useSyncExternalStore } from 'react';

const query = '(min-width: 64rem)';
const listen = changed => {
    const media = window.matchMedia(query);
    media.addEventListener('change', changed);

    return () => media.removeEventListener('change', changed);
};

/** True on a computer screen, where a second pane fits beside the first. Follows the window as it is resized. */
export default function useWide() {
    return useSyncExternalStore(listen, () => window.matchMedia(query).matches, () => false);
}
