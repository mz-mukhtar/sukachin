import { BRAND } from '../brand';
import { Head, Link, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import Filters, { priceLabel, sectionLabel } from '../Components/Filters';
import ListingCard from '../Components/ListingCard';
import { SiteFooter, SiteHeader, wrap } from '../Components/Public';
import { buttonClass, Empty, Icon, quietClass } from '../Components/ui';
import { useTranslation } from '../hooks/useTranslation';
import shopTypeLabel, { shopTypeIcon } from '../shopTypes';
import { birr } from '../format';
import { keptTokens } from '../keptItems';

/** Everything on the shelves, in one grid: the picture first, then the price. */
function Products({ products }) {
    return <ul className="grid grid-cols-2 gap-x-2.5 gap-y-5 sm:grid-cols-3 sm:gap-x-4 xl:grid-cols-4 2xl:grid-cols-5 min-[112rem]:grid-cols-6">{products.map((product, index) => <li key={product.id} data-item={product.id}>
        <ListingCard product={product} shop={product.shop} icon={shopTypeIcon(product.shop_category)} eager={index < 4} href={`/shops/${product.shop_id}/products/${product.id}`} />
    </li>)}</ul>;
}

const NOTHING = { q: '', category: '', section: '', city: '', area: '', min: '', max: '', stock: '', sort: '' };

/** The choices live in the address, so a filtered page can be sent to a friend. */
const homeUrl = filters => {
    const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();

    return query ? '/?' + query : '/';
};
const go = filters => router.get(homeUrl(filters), {}, { preserveScroll: true, preserveState: true });

function Sort({ filters, className = '' }) {
    const { t } = useTranslation();

    return <label className={'flex items-center gap-2 text-sm text-muted ' + className}><span className="max-lg:sr-only">{t('filter.sort')}</span>
        <select name="sort" value={filters.sort} onChange={event => go({ ...filters, sort: event.target.value })} className="min-h-11 w-full min-w-0 rounded-control border border-line bg-white px-3 font-semibold text-ink lg:min-h-10">
            <option value="">{t('filter.newest')}</option><option value="price_asc">{t('filter.cheapest')}</option><option value="price_desc">{t('filter.dearest')}</option>
        </select>
    </label>;
}

/** On a phone the filters slide up over the page and take effect together. */
function Sheet({ sheet, filters, types, sections, areas }) {
    const { t } = useTranslation();
    const [draft, setDraft] = useState(filters);
    useEffect(() => { setDraft(filters); }, [filters]);
    const close = () => sheet.current.close();

    return <dialog ref={sheet} aria-label={t('filter.filters')} onClose={() => setDraft(filters)} onClick={event => { if (event.target === sheet.current) close(); }} className="mx-0 mt-auto mb-0 max-h-[88dvh] w-full max-w-none overflow-hidden rounded-t-3xl bg-white p-0 text-ink backdrop:bg-ink/50 lg:hidden">
        <form className="flex max-h-[88dvh] flex-col" onSubmit={event => { event.preventDefault(); close(); go(draft); }}>
            <div className="flex items-center justify-between border-b border-line py-2 pr-2 pl-4.5"><p className="text-lg font-bold">{t('filter.filters')}</p><button type="button" aria-label={t('filter.close')} onClick={close} className="grid size-11 place-items-center rounded-full hover:bg-soft"><Icon name="close" size={22} /></button></div>
            <div className="min-h-0 flex-1 overflow-y-auto"><Filters value={draft} onChange={setDraft} types={types} sections={sections} areas={areas} /></div>
            <div className="flex gap-2.5 border-t border-line p-3"><button type="button" className={quietClass + ' flex-1'} onClick={() => setDraft({ ...NOTHING, q: draft.q, sort: draft.sort })}>{t('filter.clear')}</button><button data-show className={buttonClass + ' flex-2'}>{t('filter.show')}</button></div>
        </form>
    </dialog>;
}

/** Each shop with where it is and a taste of what it sells. */
function Shops({ shops }) {
    const { t } = useTranslation();

    return <section className="mt-8">
        <h2 className="text-xl font-bold lg:text-2xl">{t('work.shops')}</h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{shops.map(shop => <li key={shop.id} className="relative flex flex-col overflow-hidden rounded-panel bg-white shadow-card">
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

export default function Welcome({ shops, items, filters, areas, kinds, sections }) {
    const { t } = useTranslation();
    const [kept, setKept] = useState([]);
    const sheet = useRef(null);
    useEffect(() => { setKept(keptTokens()); }, []);
    useEffect(() => { sessionStorage.setItem('directory-search', location.pathname + location.search); }, [filters, items?.current_page]);
    const products = items?.data ?? [];
    const { q, category, section, city, area, min, max, stock } = filters;
    const narrowed = [
        section && [sectionLabel(t, sections.find(found => found.key === section) ?? { key: section, name: section.replace(/^n:/, '') }), { section: '' }],
        category && [shopTypeLabel(t, category), { category: '' }],
        city && [t('city.' + city), { city: '', area: '' }],
        area && [area, { area: '' }],
        (min || max) && [priceLabel(t, min, max) + ' ETB', { min: '', max: '' }],
        stock && [t('filter.stock'), { stock: '' }],
    ].filter(Boolean);
    const filtered = Boolean(q) || narrowed.length > 0;
    const types = [...new Set([...kinds, category].filter(Boolean))];
    // Shops are not chosen by price, so they step aside when a price or stock filter is on.
    const showShops = shops.data.length > 0 && !min && !max && !stock;

    return <div className="flex min-h-screen flex-col">
        <Head title={BRAND} />
        <SiteHeader skip="#directory" search={{ q, keep: { ...filters, q: '' } }} />
        <main id="directory" className={wrap + ' pt-3 pb-12 lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:items-start lg:gap-6 lg:pt-6'}>
            <aside aria-label={t('filter.filters')} className="hidden rounded-panel bg-white shadow-card lg:block">
                <Filters instant value={filters} onChange={go} types={types} sections={sections} areas={areas} />
            </aside>
            <div className="min-w-0">
                <div className="flex gap-2.5 lg:hidden">
                    <button type="button" data-filters className={quietClass + ' flex-1'} onClick={() => sheet.current.showModal()}><Icon name="settings" size={19} />{t('filter.filters')}{narrowed.length > 0 && <span className="grid size-6 place-items-center rounded-full bg-brand text-sm text-white">{narrowed.length}</span>}</button>
                    <Sort filters={filters} className="min-w-0 flex-1" />
                </div>
                <div className="mt-4 flex items-center justify-between gap-4 lg:mt-0">
                    <h1 className="text-xl font-bold lg:text-2xl">{t(filtered ? 'buy.found' : 'buy.in_stock_near')}</h1>
                    <Sort filters={filters} className="max-lg:hidden [&_select]:w-auto" />
                </div>
                {narrowed.length > 0 && <ul className="mt-3 flex flex-wrap items-center gap-2">
                    {narrowed.map(([label, without]) => <li key={label}><button type="button" aria-label={t('filter.remove', { name: label })} className="flex min-h-9 items-center gap-1.5 rounded-full bg-tint pr-2.5 pl-3.5 text-sm font-semibold text-brand" onClick={() => go({ ...filters, ...without })}>{label}<Icon name="close" size={16} /></button></li>)}
                    {narrowed.length > 1 && <li><button type="button" className="min-h-9 px-2 text-sm font-semibold underline" onClick={() => go({ ...NOTHING, q, sort: filters.sort })}>{t('filter.clear')}</button></li>}
                </ul>}
                {kept.length > 0 && <Link data-my-keep href={'/kept/' + kept[0]} className={quietClass + ' mt-3 w-full sm:w-auto'}><Icon name="hold" size={20} />{t('keep.mine')}</Link>}
                {q && showShops && <Shops shops={shops.data} />}
                <div className="mt-3 lg:mt-4">
                    {products.length > 0 && <Products products={products} />}
                    {!products.length && !(q && showShops) && <Empty icon="search">{t(filtered ? 'buy.nothing' : 'home.empty')}</Empty>}
                </div>
                {(items?.prev_page_url || items?.next_page_url) && <nav className="mt-6 flex justify-between gap-3">
                    {items.prev_page_url ? <Link className={quietClass} href={items.prev_page_url}><Icon name="back" size={18} />{t('home.previous')}</Link> : <span />}
                    {items.next_page_url && <Link className={buttonClass} href={items.next_page_url}>{t('sell.show_more')}<Icon name="next" size={18} /></Link>}
                </nav>}
                {!q && showShops && <Shops shops={shops.data} />}
                {!filtered && products.length > 0 && <section id="how" className="mt-10 scroll-mt-32">
                    <h2 className="text-xl font-bold lg:text-2xl">{t('buy.how')}</h2>
                    <ol className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-3">{[['search', 'find'], ['hold', 'keep'], ['store', 'pay']].map(([icon, key], index) => <li key={key} className="flex gap-3 border-t-2 border-forest pt-3">
                        <Icon name={icon} size={24} className="mt-0.5 text-brand" />
                        <span><span className="block leading-snug font-bold"><span className="num mr-2 text-muted">{index + 1}</span>{t('buy.how_' + key)}</span><span className="mt-1 block text-[0.9375rem] text-muted">{t('buy.how_' + key + '_help')}</span></span>
                    </li>)}</ol>
                </section>}
            </div>
        </main>
        <Sheet sheet={sheet} filters={filters} types={types} sections={sections} areas={areas} />
        <SiteFooter />
    </div>;
}
