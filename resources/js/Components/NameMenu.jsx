import { Link, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { Icon } from './ui';

const row = 'flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left font-medium hover:bg-soft aria-[current=page]:bg-tint';

/** The person's own name at the top: tapping it opens their account and the way out. */
export default function NameMenu({ onSignOut, onTour }) {
    const { t } = useTranslation();
    const { account, accountRoutes } = usePage().props;
    const page = usePage();
    const [open, setOpen] = useState(false);
    const box = useRef(null);
    useEffect(() => { setOpen(false); }, [page.url]);
    useEffect(() => {
        if (!open) return;
        const away = event => { if (!box.current.contains(event.target)) setOpen(false); };
        const escape = event => { if (event.key === 'Escape') setOpen(false); };
        document.addEventListener('pointerdown', away);
        document.addEventListener('keydown', escape);

        return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', escape); };
    }, [open]);
    const name = account?.name ?? '';

    return <div ref={box} className="relative">
        <button type="button" data-me data-tour="me" aria-expanded={open} aria-label={name + ', ' + t('authui.account')} onClick={() => setOpen(!open)}
            className="flex min-h-11 items-center gap-2 rounded-control px-1.5 hover:bg-soft aria-expanded:bg-soft">
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-forest font-bold text-sun">{[...name.trim()][0]?.toUpperCase()}</span>
            <span className="hidden max-w-40 truncate text-[0.9375rem] font-semibold lg:block">{name}</span>
            <Icon name="down" size={16} className="hidden text-muted lg:block" />
        </button>
        <div hidden={!open} className="absolute top-full right-0 z-40 mt-2 w-64 rounded-panel bg-white p-1.5 text-ink shadow-card ring-1 ring-line">
            <p className="border-b border-line px-3 pt-1.5 pb-2.5"><span className="block font-bold wrap-anywhere">{name}</span><span className="block truncate text-sm text-muted">{account?.email}</span></p>
            <nav aria-label={t('authui.account')} className="mt-1 grid">
                <Link href={accountRoutes.account} aria-current={page.url.split('?')[0] === '/account' ? 'page' : undefined} className={row}><Icon name="person" size={19} />{t('authui.account')}</Link>
                {onTour && <button type="button" data-start-tour className={row} onClick={() => { setOpen(false); onTour(); }}><Icon name="info" size={19} />{t('tour.again')}</button>}
                <Link data-logout href={accountRoutes.logout} method="post" as="button" onClick={onSignOut} className={row + ' text-berbere'}><Icon name="leave" size={19} />{t('authui.logout')}</Link>
            </nav>
        </div>
    </div>;
}
