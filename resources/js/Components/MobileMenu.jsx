import { useEffect, useRef } from 'react';
import { usePage } from '@inertiajs/react';
import { useTranslation } from '../hooks/useTranslation';
import { Icon, iconClass } from './ui';

/** The phone's menu, which rises from the bottom where the thumb is. */
export default function MobileMenu({ children, id = 'portal-drawer', className = '' }) {
    const { t } = useTranslation();
    const dialog = useRef(null);
    const page = usePage();
    useEffect(() => { dialog.current?.close(); }, [page.url]);

    return <div className="lg:hidden">
        <button className={iconClass + ' -mr-2 ' + className} type="button" aria-label={t('work.menu')} aria-haspopup="dialog" aria-controls={id} onClick={() => dialog.current.showModal()}><Icon name="menu" size={26} /></button>
        <dialog ref={dialog} id={id} aria-label={t('work.menu')} onClick={event => event.target === dialog.current && dialog.current.close()} className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-white p-0 text-ink">
            <div className="p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                <div className="mb-2 flex items-center justify-between"><strong className="px-3 text-xl">{t('work.menu')}</strong><button type="button" aria-label={t('work.close_menu')} className={iconClass} onClick={() => dialog.current.close()}><Icon name="close" /></button></div>
                {children}
            </div>
        </dialog>
    </div>;
}
