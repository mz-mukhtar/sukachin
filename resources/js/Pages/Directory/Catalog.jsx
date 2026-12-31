import { birr, unitName } from '../../format';
import { useEffect } from 'react';
import ShopContact from '../../Components/ShopContact';
import ShareBox from '../../Components/ShareBox';
import { Link } from '@inertiajs/react';
import ListingCard, { ProductImage } from '../../Components/ListingCard';
import { Availability, MarketPager, Storefront, primary, secondary } from '../../Components/Storefront';
import { useTranslation } from '../../hooks/useTranslation';

/** "Open now, until 22:00", and which days the shop is closed. Said only when the owner has set hours. */
function OpenNow({ open }) {
    const { t } = useTranslation();
    if (!open) return null;
    const next = open.next_from && (open.next_day ? t('buy.opens_on', { day: t('adminui.' + open.next_day), time: open.next_from }) : t('buy.opens_at', { time: open.next_from }));

    return <div data-open={open.open}>
        <p className={'font-extrabold ' + (open.open ? 'text-brand-dark' : 'text-red-800')}>{open.open ? t('buy.open_until', { time: open.until }) : t('buy.closed_now')}{!open.open && next && ' · ' + next}</p>
        {open.closed_days.length > 0 && open.closed_days.length < 7 && <p>{t('buy.closed_on', { days: open.closed_days.map(day => t('adminui.' + day)).join(', ') })}</p>}
    </div>;
}

function Contact({ shop, product }) {
    const { t } = useTranslation();
    return <section className="space-y-2 text-sm">
        <OpenNow open={shop.open}/>
        {shop.address && <p>{shop.address}</p>}
        <ShopContact shop={shop} product={product}/>
        {shop.map && <a className={secondary} href={shop.map} target="_blank" rel="noreferrer">{t('buy.show_way')}</a>}
        {shop.times && <details><summary className="min-h-11 cursor-pointer py-3 font-semibold">{t('adminui.hours')}</summary>
            <dl>{Object.entries(shop.times).map(([day, value]) => <div className="flex gap-3" key={day}><dt>{t('adminui.' + day)}</dt><dd>{value ? value.from + ' – ' + value.to : t('buy.closed_day')}</dd></div>)}</dl>
        </details>}
        {Object.keys(shop.hours ?? {}).length > 0 && <details><summary className="min-h-11 cursor-pointer py-3 font-semibold">{t('adminui.hours')}</summary>
            <dl>{Object.entries(shop.hours).map(([day, value]) => <div className="flex gap-3" key={day}><dt>{day === 'Mon-Fri' ? t('adminui.Mon') + '–' + t('adminui.Fri') : t('adminui.' + day)}</dt><dd>{value}</dd></div>)}</dl>
        </details>}
    </section>;
}

export default function Catalog({ shop, product, products, q, sharing }) {
    const { t } = useTranslation();
    const shopPath = `/shops/${shop.id}`;
    const lastPath = (key, path) => {
        const saved = sessionStorage.getItem(key);
        if (saved && (saved === path || saved.startsWith(path+'?'))) return saved;
        return path;
    };
    useEffect(()=>{if (!product) sessionStorage.setItem('catalog-'+shop.id,shopPath+location.search);},[shop.id,product,q,products?.current_page,shopPath]);
    return <Storefront title={product?.name ?? shop.name}>
        <main id="catalog" className="market-wrap py-5">
            {product ? <article className="market-shop grid gap-5 md:grid-cols-2">
                <div className="space-y-3 md:col-start-2 md:row-start-1">
                    <Link className="inline-flex min-h-11 items-center font-semibold underline" href={lastPath('catalog-'+shop.id,shopPath)}>{shop.name}</Link>
                    <h1 className="market-title">{product.name}</h1>
                    <p className="text-2xl font-semibold">{birr(product.price)} ETB{product.unit === 'kg' && ' / ' + unitName(t, 'kg')}</p>
                    <Availability value={product.availability}/>
                    {product.availability === 'in_stock' && <div className="space-y-1">
                        <p className="text-sm">{t('keep.offer')}</p>
                        {shop.open?.open === false ? <p data-keep-closed className="font-semibold">{t('keep.closed')}</p>
                            : <Link data-keep href={`${shopPath}/products/${product.id}/keep`} className={primary + ' w-full'}>{t('keep.action')}</Link>}
                    </div>}
                    <Contact shop={shop} product={product}/>
                    {sharing && <ShareBox key={product.id} shop={shop} product={product} sharing={sharing}/>}
                    {product.description && <p className="whitespace-pre-line">{product.description}</p>}
                    <Link className={secondary} href={lastPath('directory-search','/')}>{t('home.shops')}</Link>
                </div>
                <div className={'row-start-1 overflow-hidden rounded-xl md:col-start-1 '+(product.image_url?'h-72 sm:h-80':'h-20 md:h-40')}><ProductImage eager key={product.image_url} url={sharing?.pictures?.[0] ?? product.image_url} backup={product.image_url} name={product.name} fallback={t('home.imageUnavailable')}/></div>
            </article> : <>
                <Link className="workspace-tab mb-2" href={lastPath('directory-search','/')}>{t('home.shops')}</Link>
                <section className="market-shop grid items-start gap-4 sm:grid-cols-2"><div><h1 className="market-title">{shop.name}</h1>
                    {shop.description && <p className="mt-2">{shop.description}</p>}</div><Contact shop={shop}/></section>
                <h2 className="market-heading">{t('catalogui.products')}</h2>
                <form action={shopPath} role="search" className="my-3 flex max-w-xl flex-wrap items-end gap-2">
                    <label className="min-w-36 flex-1 text-sm font-semibold">{t('owner.product_name')}<input type="search" name="q" maxLength={100} defaultValue={q} className="market-input"/></label>
                    <button className={primary}>{t('directory.find')}</button>{q && <Link className={secondary} href={shopPath}>{t('directory.clear')}</Link>}
                </form>
                <ul className="market-grid">{products.data.map((item, index) => <li key={item.id}><ListingCard eager={index === 0} product={item} heading="h3" href={`${shopPath}/products/${item.id}`}/></li>)}</ul>
                {!products.data.length && <p className="market-shop">{t(q ? 'directory.noMatch' : 'home.noProducts')}</p>}
                <MarketPager page={products}/>
            </>}
        </main>
    </Storefront>;
}
