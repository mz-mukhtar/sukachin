import { router, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { buttonClass, Card, linkClass, quietClass } from './ui';

// Every screen an owner has, in the order a new shop needs them. A screen that is not in the menu (a tool that is off) is left out.
const screens = [
    ['adminui.portal', 'welcome'], ['catalogui.products', 'products'], ['catalogui.categories', 'categories'], ['inventory.title', 'stock'],
    ['retail.sales', 'sell'], ['keep.title', 'kept'], ['retail.returns', 'returns'], ['retail.customers', 'customers'], ['catalogui.suppliers', 'suppliers'],
    ['retail.reports', 'reports'], ['pay.check_title', 'check'], ['pay.money_out', 'money_out'], ['retail.expenses', 'expenses'], ['log.title', 'log'],
    ['msg.title', 'messages'], ['adminui.settings', 'settings'], ['me', 'me'],
];
const SEEN = 'ethionext_tour_done';

// Where the walk is. Kept outside the screen, because the walk moves from one screen to the next.
let walking = null;
export const onTheWalk = () => walking !== null;

export const tourSeen = () => { try { return localStorage.getItem(SEEN) === '1'; } catch { return true; } };
export const rememberTour = () => { try { localStorage.setItem(SEEN, '1'); } catch { /* the offer simply shows again */ } };

const shown = name => [...document.querySelectorAll(`[data-tour="${name}"]`)].find(element => element.getClientRects().length);

/** A walk round the shop: opens each screen in turn and says what the owner does there. */
export default function Tour({ onClose }) {
    const { t } = useTranslation();
    const { navigation = [] } = usePage().props;
    const page = usePage();
    const steps = screens
        .map(([target, word]) => ({ target, word, url: navigation.find(link => link.label === target)?.url }))
        .filter(step => step.url || step.target === 'me');
    const dialog = useRef(null), next = useRef(null), card = useRef(null);
    const [at, setAt] = useState(() => Math.min(walking ?? 0, steps.length - 1));
    const [going, setGoing] = useState(false);
    const [place, setPlace] = useState({});
    const { target, word } = steps[at];
    // The first card is about the whole shop, so nothing is lit for it.
    const lit = at > 0 ? target : null;
    const last = at === steps.length - 1;
    const end = () => { walking = null; rememberTour(); onClose(); };
    const show = (index, url) => {
        walking = index;
        if (url && new URL(url).pathname !== page.url.split('?')[0]) {
            setGoing(true);
            router.visit(url, { viewTransition: false, onFinish: () => { setGoing(false); setAt(index); } });
        } else setAt(index);
    };
    const finish = () => { end(); router.visit(steps[0].url); };
    // Opened before the card is measured: a closed dialog has no size.
    useLayoutEffect(() => { walking ??= 0; dialog.current.showModal(); }, []);
    // The walk starts on Home, wherever it was asked for.
    useEffect(() => { if (walking === 0) show(0, steps[0].url); }, []);
    useEffect(() => { next.current?.focus({ preventScroll: true }); }, [at, going]);
    const measure = useCallback(() => {
        const element = lit && (shown(lit) ?? shown('more'));
        element?.scrollIntoView({ block: 'nearest' });
        const spot = element?.getBoundingClientRect();
        const wide = window.innerWidth, high = window.innerHeight, height = card.current.offsetHeight, width = card.current.offsetWidth;
        const within = (value, most) => Math.max(12, Math.min(value, most - 12));
        let position = { left: (wide - width) / 2, top: (high - height) / 2 };
        if (spot) {
            if (wide >= 1024 && spot.right < 300) position = { left: spot.right + 20, top: within(spot.top - 12, high - height) };
            else position = { left: within(spot.left + spot.width / 2 - width / 2, wide - width), top: within(spot.top > high / 2 ? spot.top - height - 16 : spot.bottom + 16, high - height) };
        }
        setPlace({ spot, position, under: Boolean(lit) && !shown(lit) });
    }, [lit]);
    useLayoutEffect(() => {
        measure();
        // Again once the screen has settled: the sidebar scrolls to the current place after this runs.
        const frame = requestAnimationFrame(measure);
        window.addEventListener('resize', measure);

        return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', measure); };
    }, [measure]);
    const { spot, position, under } = place;

    // The screen behind stays easy to see, since the walk is about it.
    return <dialog ref={dialog} data-tour-box data-step={word} aria-labelledby="tour-title" onCancel={end}
        className={'fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 text-ink backdrop:bg-transparent ' + (spot ? '' : 'bg-forest/60!')}>
        {spot && <span aria-hidden="true" className="absolute rounded-tile ring-3 ring-sun" style={{ left: spot.left - 4, top: spot.top - 4, width: spot.width + 8, height: spot.height + 8, boxShadow: '0 0 0 200vmax rgb(11 38 29 / 0.4)' }} />}
        <div ref={card} className="absolute w-[min(22rem,calc(100vw-1.5rem))]" style={position}>
            <Card className="ring-1 ring-line">
                <p className="text-sm text-muted">{t('tour.count', { n: at + 1, total: steps.length })}</p>
                <h2 id="tour-title" className="mt-1 text-xl font-bold">{t(`tour.${word}`)}</h2>
                <p className="mt-2 text-[0.9375rem] text-muted">{t(`tour.${word}_help`)}</p>
                {under && spot && <p className="mt-2 text-[0.9375rem] font-semibold">{t('tour.under_more')}</p>}
                <div className="mt-4 flex items-center justify-between gap-3">
                    <button type="button" data-tour-skip className={linkClass} onClick={end}>{last ? '' : t('tour.skip')}</button>
                    <span className="flex gap-2">
                        {at > 0 && <button type="button" disabled={going} className={quietClass} onClick={() => show(at - 1, steps[at - 1].url)}>{t('buy.back')}</button>}
                        <button ref={next} type="button" data-tour-next disabled={going} className={buttonClass} onClick={() => (last ? finish() : show(at + 1, steps[at + 1].url))}>{t(last ? 'tour.done' : 'tour.next')}</button>
                    </span>
                </div>
            </Card>
        </div>
    </dialog>;
}

/** Offered once on Home to an owner who has not taken or turned down the walk. */
export function TourOffer({ onStart }) {
    const { t } = useTranslation();
    const [hidden, setHidden] = useState(tourSeen);
    if (hidden) return null;

    return <Card className="mb-4"><div data-tour-offer className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><p className="font-bold">{t('tour.offer')}</p><p className="text-[0.9375rem] text-muted">{t('tour.offer_help')}</p></div>
        <span className="flex gap-2">
            <button type="button" className={quietClass} onClick={() => { rememberTour(); setHidden(true); }}>{t('tour.not_now')}</button>
            <button type="button" data-start-tour className={buttonClass} onClick={() => { setHidden(true); onStart(); }}>{t('tour.start')}</button>
        </span>
    </div></Card>;
}
