import { Link } from '@inertiajs/react';
import { Icon, linkClass, tones } from './ui';
import { useTranslation } from '../hooks/useTranslation';

export function visibilityLabel(archived, published, blocker) {
    if (archived) return 'owner.archived_hidden';
    if (!published) return 'catalogui.unpublished';
    return blocker ? 'owner.marked_hidden' : 'owner.visible';
}

export default function ListingStatus({ listing }) {
    const { t } = useTranslation();
    const { archived, published, blocker, settings } = listing;
    const shown = !archived && published && !blocker;

    return <section aria-live="polite" className={'flex gap-3.5 rounded-panel p-4 ' + (shown ? tones.good : tones.plain)}>
        <Icon name={shown ? 'check' : 'alert'} className="mt-0.5" /><div><h2 className="font-semibold">{t(visibilityLabel(archived, published, blocker))}</h2>
            {!archived && <p className="mt-1 text-[0.9375rem]">{t(blocker ? `owner.${blocker}` : published ? 'owner.directory_selection' : 'owner.draft_help')}</p>}
            {settings && <Link href={settings} className={linkClass}>{t('adminui.settings')}</Link>}</div>
    </section>;
}
