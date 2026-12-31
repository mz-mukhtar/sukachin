import { Head, Link, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { ProductImage } from '../Components/ListingCard';
import { Language } from '../Components/Public';
import { Availability } from '../Components/Storefront';
import { buttonClass, quietClass } from '../Components/ui';
import { useTranslation } from '../hooks/useTranslation';
import shopTypeLabel from '../shopTypes';
import { birr, unitName } from '../format';
import { keptTokens } from '../keptItems';

export default function Welcome({ shops, items, filters, shopTypes }) {
    const { t, locale } = useTranslation();
    const { account, accountRoutes } = usePage().props;
    const [kept, setKept] = useState([]);
    useEffect(() => { document.documentElement.lang = locale; }, [locale]);
    useEffect(() => { setKept(keptTokens()); }, []);
    useEffect(() => { sessionStorage.setItem('directory-search', location.pathname + location.search); }, [filters.q, filters.category, items?.current_page]);
    const products = items?.data ?? [];
    const filtered = Boolean(filters.q || filters.category);
    const chip = on => 'flex min-h-11 shrink-0 items-center rounded-full px-4 font-semibold ' + (on ? 'bg-ink text-white' : 'bg-soft text-ink');
    const types = [...new Set([...shopTypes, filters.category].filter(Boolean))];

    return <div className="min-h-screen bg-white text-ink">
        <Head title="EthioNext Shop" />
        <header className="bg-brand text-white"><div className="mx-auto max-w-3xl space-y-3 px-4 py-3">
            <div className="flex items-center justify-between gap-2"><h1 className="text-xl font-extrabold">EthioNext Shop</h1><Language light /></div>
            <form action="/" role="search" className="flex gap-2">
                <input type="search" name="q" key={filters.q} defaultValue={filters.q} maxLength={100} aria-label={t('buy.looking_for')} placeholder={t('buy.looking_for')} className="h-12 min-w-0 flex-1 rounded-[14px] bg-white px-4 text-lg text-ink" />
                {filters.category && <input type="hidden" name="category" value={filters.category} />}
                <button className="h-12 rounded-[14px] bg-sun px-4 font-extrabold text-ink">{t('directory.find')}</button>
            </form>
        </div></header>
        <main id="directory" className="mx-auto max-w-3xl space-y-4 px-4 py-3">
            <nav aria-label={t('directory.category')} className="flex gap-2 overflow-x-auto pb-1">
                <Link href={filters.q ? '/?q=' + encodeURIComponent(filters.q) : '/'} className={chip(!filters.category)}>{t('sell.all')}</Link>
                {types.map(type => <Link key={type} href={'/?' + new URLSearchParams({ ...(filters.q ? { q: filters.q } : {}), category: type })} className={chip(filters.category === type)}>{shopTypeLabel(t, type)}</Link>)}
            </nav>
            {kept.length > 0 && <Link data-my-keep href={'/kept/' + kept[0]} className={quietClass + ' w-full'}>{t('keep.mine')}</Link>}
            <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-amber-100 p-4">
                <p><span className="block text-lg font-extrabold">{t('buy.have_shop')}</span><span className="block text-sm">{t('buy.first_free')}</span></p>
                <p className="flex gap-3 text-sm font-bold"><Link className="inline-flex min-h-11 items-center underline" href="/about">{t('buy.about')}</Link>
                    <Link className="inline-flex min-h-11 items-center underline" href="/prices">{t('buy.prices')}</Link>
                    <Link className="inline-flex min-h-11 items-center underline" href={account ? accountRoutes.account : accountRoutes.login}>{t(account ? 'authui.account' : 'authui.login')}</Link></p>
            </section>
            {filtered && shops.data.length > 0 && <ul className="flex gap-2 overflow-x-auto">{shops.data.map(shop => <li key={shop.id}><Link className={chip(false)} href={'/shops/' + shop.id}>{shop.name}</Link></li>)}</ul>}
            <h2 className="text-lg font-extrabold">{t(filtered ? 'buy.found' : 'buy.in_stock_near')}</h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">{products.map((product, index) => <li key={product.id} data-item={product.id}>
                <Link href={`/shops/${product.shop_id}/products/${product.id}`} className="block">
                    <span className="block aspect-square overflow-hidden rounded-2xl bg-tint"><ProductImage eager={index < 2} url={product.card ?? product.image_url} backup={product.card && product.image_url} name={product.name} fallback={t('home.imageUnavailable')} /></span>
                    <span className="mt-1 block text-lg font-extrabold">{birr(product.price)} ETB{product.unit === 'kg' && <span className="text-sm font-semibold"> / {unitName(t, 'kg')}</span>}</span>
                    <span className="line-clamp-2 leading-tight font-semibold wrap-anywhere">{product.name}</span>
                    <span className="block truncate text-sm text-muted">{product.shop}</span>
                    {product.availability !== 'in_stock' && <Availability value={product.availability} />}
                </Link>
            </li>)}</ul>
            {!products.length && <p className="py-6 text-center text-muted">{t(filtered ? 'buy.nothing' : 'home.empty')}</p>}
            <nav className="flex justify-between gap-3">
                {items?.prev_page_url ? <Link className={quietClass} href={items.prev_page_url}>{t('home.previous')}</Link> : <span />}
                {items?.next_page_url && <Link className={buttonClass} href={items.next_page_url}>{t('sell.show_more')}</Link>}
            </nav>
            <footer className="flex justify-between border-t border-line pt-3 text-sm text-muted"><span>{t('home.eyebrow')}</span><Link className="underline" href="/privacy">{t('public.privacy_title')}</Link></footer>
        </main>
    </div>;
}
