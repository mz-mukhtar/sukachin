import { Link } from '@inertiajs/react';
import { Storefront } from '../../Components/Storefront';
import { buttonClass, Icon } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

export default function Unavailable() {
    const { t } = useTranslation();

    return <Storefront title={t('directory.unavailable')} main="catalog"><main id="catalog" className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center px-5 py-20 text-center">
        <span className="grid size-16 place-items-center rounded-full bg-soft text-muted"><Icon name="search" size={28} /></span>
        <h1 className="mt-5 text-3xl font-bold">{t('directory.unavailable')}</h1>
        <Link href="/" className={buttonClass + ' mt-6'}>{t('home.shops')}</Link>
    </main></Storefront>;
}
