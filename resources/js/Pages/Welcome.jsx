import { BRAND } from '../brand';
import { Head, Link } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import ListingCard, { ProductImage, productGrid } from '../Components/ListingCard';
import { Availability } from '../Components/Storefront';
import { SiteFooter, SiteHeader, wrap } from '../Components/Public';
import { buttonClass, chipLink, Empty, Icon, quietClass } from '../Components/ui';
import { useTranslation } from '../hooks/useTranslation';
import shopTypeLabel from '../shopTypes';
import { birr } from '../format';
import { keptTokens } from '../keptItems';

/** Goods with a photo are shown large. The rest read as a price list, which looks finished without one. */
function Products({ products }) {
    const { t } = useTranslation();
    const pictured = products.filter(product => product.image_url || product.card), listed = products.filter(product => !(product.image_url || product.card));
    const price = product => <>{birr(product.price)} <span className="etb">ETB{product.unit === 'kg' && ' / ' + t('unit.kg')}</span></>;
    const state = product => product.availability !== 'in_stock' && <span className="mt-1 block"><Availability value={product.availability} /></span>;
    const open = product => `/shops/${product.shop_id}/products/${product.id}`;

    return <>
        {pictured.length > 0 && <ul className={productGrid}>{pictured.map((product, index) => <li key={product.id} data-item={product.id}>
            <Link href={open(product)} className="group block">
                <span className="block aspect-square overflow-hidden rounded-panel bg-white shadow-card"><span className="block size-full transition-transform duration-300 group-hover:scale-[1.03]"><ProductImage eager={index < 2} url={product.card ?? product.image_url} backup={product.card && product.image_url} name={product.name} fallback={t('home.imageUnavailable')} /></span></span>
                <span className="num mt-2.5 block text-[1.35rem] leading-none">{price(product)}</span>
                <span className="mt-1.5 line-clamp-2 leading-snug font-medium wrap-anywhere">{product.name}</span>
                <span className="mt-0.5 block truncate text-sm text-muted">{product.shop}</span>
                {state(product)}
            </Link>
        </li>)}</ul>}
        {listed.length > 0 && <ul data-price-list className={'grid gap-px overflow-hidden rounded-panel bg-line shadow-card md:grid-cols-2 xl:grid-cols-3 ' + (pictured.length ? 'mt-6' : '')}>{listed.map((product, index) => <li key={product.id} data-item={product.id} className={'bg-white ' + (listed.length % 2 && index === listed.length - 1 ? 'md:max-xl:col-span-2' : '')}>
            <Link href={open(product)} className="flex h-full items-center gap-4 px-4 py-3.5 hover:bg-page sm:px-5">
                <span className="min-w-0 flex-1"><span className="block text-[1.0625rem] leading-snug font-semibold wrap-anywhere">{product.name}</span><span className="mt-0.5 block truncate text-sm text-muted">{product.shop}</span>{state(product)}</span>
                <span className="num shrink-0 text-right text-[1.35rem] leading-none">{price(product)}</span>
            </Link>
        </li>)}{Array.from({ length: (3 - listed.length % 3) % 3 }, (_, i) => <li key={'gap' + i} aria-hidden="true" className="hidden bg-white xl:block" />)}</ul>}
    </>;
}

/** Each shop with where it is and a taste of what it sells. */
function Shops({ shops }) {
    const { t } = useTranslation();

    return <section className="mt-10 lg:mt-14">
        <h2 className="text-2xl font-bold lg:text-3xl">{t('work.shops')}</h2>
        <ul className="mt-4 grid gap-4 md:grid-cols-2 lg:mt-6 lg:grid-cols-3">{shops.map(shop => <li key={shop.id} className="relative flex flex-col overflow-hidden rounded-panel bg-white shadow-card">
            <div className="on-dark flex items-center gap-3.5 deep px-5 py-4">
                {shop.picture ? <img src={shop.picture} alt="" loading="lazy" className={'size-12 shrink-0 rounded-tile bg-white ' + (shop.picture_wide ? 'object-cover' : 'object-contain')} />
                    : <span className="grid size-12 shrink-0 place-items-center rounded-tile bg-white/10 text-sun"><Icon name="store" size={26} /></span>}
                <span className="min-w-0"><Link className="block text-lg leading-snug font-bold wrap-anywhere after:absolute after:inset-0 after:rounded-panel" href={'/shops/' + shop.id}>{shop.name}</Link>{shop.category && <span className="block text-sm text-white/80">{shopTypeLabel(t, shop.category)}</span>}</span>
            </div>
            <div className="flex flex-1 flex-col px-5 py-3">
                {shop.address && <p className="flex gap-2 text-[0.9375rem] text-muted"><Icon name="pin" size={18} className="mt-0.5" /><span className="wrap-anywhere">{shop.address}</span></p>}
                {shop.products.length > 0 && <ul className="mt-1 divide-y divide-line">{shop.products.slice(0, 3).map(product => <li key={product.id} className="flex items-baseline justify-between gap-3 py-2"><span className="min-w-0 truncate">{product.name}</span><span className="num shrink-0 text-lg">{birr(product.price)}</span></li>)}</ul>}
                <p className="mt-auto flex items-center justify-between gap-3 pt-2 font-semibold text-brand">{t('buy.see_all', { n: shop.product_count })}<Icon name="next" size={18} /></p>
            </div>
        </li>)}</ul>
    </section>;
}

export default function Welcome({ shops, items, filters, shopTypes }) {
    const { t } = useTranslation();
    const [kept, setKept] = useState([]);
    useEffect(() => { setKept(keptTokens()); }, []);
    useEffect(() => { sessionStorage.setItem('directory-search', location.pathname + location.search); }, [filters.q, filters.category, items?.current_page]);
    const products = items?.data ?? [];
    const filtered = Boolean(filters.q || filters.category);
    const types = [...new Set([...shopTypes, filters.category].filter(Boolean))];
    const Title = filtered ? 'h1' : 'h2';

    return <div className="flex min-h-screen flex-col">
        <Head title={BRAND} />
        <SiteHeader skip="#directory">
            <div className={wrap + ' grid items-end gap-x-16 gap-y-5 pt-5 pb-6 ' + (filtered ? '' : 'sm:pt-10 lg:grid-cols-[1.15fr_1fr] lg:pt-20 lg:pb-16')}>
                {!filtered && <h1 className="max-w-xl text-[2.125rem] leading-[1.06] font-bold tracking-[-0.035em] sm:text-5xl lg:text-[4.25rem]">{t('home.title')}</h1>}
                <form action="/" role="search" className={'flex gap-1.5 rounded-panel bg-white p-1.5 shadow-card focus-within:ring-2 focus-within:ring-brand ' + (filtered ? 'max-w-2xl' : 'lg:mb-2')}>
                    <label className="flex min-w-0 flex-1 items-center gap-2.5 pl-3"><Icon name="search" className="text-muted" />
                        <input type="search" name="q" key={filters.q} defaultValue={filters.q} maxLength={100} aria-label={t('buy.looking_for')} placeholder={t('buy.looking_for')} className="h-12 w-full min-w-0 text-ellipsis bg-transparent sm:text-lg placeholder:text-muted focus:outline-none" /></label>
                    {filters.category && <input type="hidden" name="category" value={filters.category} />}
                    <button className={buttonClass + ' min-h-12 px-5'}>{t('directory.find')}</button>
                </form>
            </div>
        </SiteHeader>
        <main id="directory" className={wrap + ' pt-5 pb-14 lg:pt-8'}>
            <nav aria-label={t('directory.category')} className="rail pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
                <Link href={filters.q ? '/?q=' + encodeURIComponent(filters.q) : '/'} aria-current={filters.category ? undefined : 'true'} className={chipLink(!filters.category)}>{t('sell.all')}</Link>
                {types.map(type => <Link key={type} href={'/?' + new URLSearchParams({ ...(filters.q ? { q: filters.q } : {}), category: type })} aria-current={filters.category === type ? 'true' : undefined} className={chipLink(filters.category === type)}>{shopTypeLabel(t, type)}</Link>)}
            </nav>
            {kept.length > 0 && <Link data-my-keep href={'/kept/' + kept[0]} className={quietClass + ' mt-4 w-full sm:w-auto'}><Icon name="hold" size={20} />{t('keep.mine')}</Link>}
            {filtered && shops.data.length > 0 && <Shops shops={shops.data} />}
            {(products.length > 0 || !filtered) && <Title className="mt-6 mb-4 text-2xl font-bold lg:mt-9 lg:mb-6 lg:text-3xl">{t(filtered ? 'buy.found' : 'buy.in_stock_near')}</Title>}
            <Products products={products} />
            {!products.length && !(filtered && shops.data.length) && <div className="mt-6"><Empty icon="search">{t(filtered ? 'buy.nothing' : 'home.empty')}</Empty></div>}
            {(items?.prev_page_url || items?.next_page_url) && <nav className="mt-8 flex justify-between gap-3">
                {items.prev_page_url ? <Link className={quietClass} href={items.prev_page_url}><Icon name="back" size={18} />{t('home.previous')}</Link> : <span />}
                {items.next_page_url && <Link className={buttonClass} href={items.next_page_url}>{t('sell.show_more')}<Icon name="next" size={18} /></Link>}
            </nav>}
            {!filtered && shops.data.length > 0 && <Shops shops={shops.data} />}
            {!filtered && products.length > 0 && <section id="how" className="mt-12 scroll-mt-24 lg:mt-20">
                <h2 className="text-2xl font-bold lg:text-3xl">{t('buy.how')}</h2>
                <ol className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-3 lg:mt-6">{[['search', 'find'], ['hold', 'keep'], ['store', 'pay']].map(([icon, key], index) => <li key={key} className="flex gap-4 border-t-2 border-forest pt-4">
                    <Icon name={icon} size={26} className="mt-0.5 text-brand" />
                    <span><span className="block text-lg leading-snug font-bold"><span className="num mr-2 text-muted">{index + 1}</span>{t('buy.how_' + key)}</span><span className="mt-1 block text-[0.9375rem] text-muted">{t('buy.how_' + key + '_help')}</span></span>
                </li>)}</ol>
            </section>}
        </main>
        <SiteFooter sell />
    </div>;
}
