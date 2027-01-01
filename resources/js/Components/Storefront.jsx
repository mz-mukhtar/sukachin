import { Head, Link } from '@inertiajs/react';
import { useTranslation } from '../hooks/useTranslation';
import { SiteFooter, SiteHeader } from './Public';
import { Badge, Icon, quietClass } from './ui';

export function Storefront({ title, main, children, search }) {
    return <div className="flex min-h-screen flex-col"><Head title={title} /><SiteHeader list search={search} skip={'#' + main} />{children}<SiteFooter /></div>;
}

export function MarketPager({ page }) {
    const { t } = useTranslation();

    return page.last_page > 1 && <nav className="mt-8 flex flex-wrap items-center justify-between gap-3">
        {page.prev_page_url && <Link className={quietClass} href={page.prev_page_url}><Icon name="back" size={18} />{t('home.previous')}</Link>}
        <span className="text-[0.9375rem] text-muted">{t('home.page', { current: page.current_page, last: page.last_page })}</span>
        {page.next_page_url && <Link className={quietClass} href={page.next_page_url}>{t('home.next')}<Icon name="next" size={18} /></Link>}
    </nav>;
}

const labels = { in_stock: ['home.inStock', 'good'], out_of_stock: ['home.outOfStock', 'plain'], ask_shop: ['home.askShop', 'wait'], kept: ['keep.is_kept', 'wait'] };
export function Availability({ value }) {
    const { t } = useTranslation();

    return <Badge tone={labels[value][1]}>{t(labels[value][0])}</Badge>;
}
