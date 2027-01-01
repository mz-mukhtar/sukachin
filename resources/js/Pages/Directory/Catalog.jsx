import { birr, unitName } from '../../format';
import { useEffect } from 'react';
import ShopContact from '../../Components/ShopContact';
import ShareBox from '../../Components/ShareBox';
import { Link } from '@inertiajs/react';
import ListingCard, { ProductImage, productGrid } from '../../Components/ListingCard';
import { wrap } from '../../Components/Public';
import { Availability, MarketPager, Storefront } from '../../Components/Storefront';
import { bigClass, buttonClass, Card, Empty, Icon, inputClass, linkClass, More, Notice, Pairs, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

/** "Open now, until 22:00", and which days the shop is closed. Said only when the owner has set hours. */
function OpenNow({ open }) {
    const { t } = useTranslation();
    if (!open) return null;
    const next = open.next_from && (open.next_day ? t('buy.opens_on', { day: t('adminui.' + open.next_day), time: open.next_from }) : t('buy.opens_at', { time: open.next_from }));

    return <div data-open={open.open}>
        <p className={'flex items-center gap-2 font-semibold ' + (open.open ? 'text-brand' : 'text-berbere')}><span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-current" />{open.open ? t('buy.open_until', { time: open.until }) : t('buy.closed_now')}{!open.open && next && ', ' + next}</p>
        {open.closed_days.length > 0 && open.closed_days.length < 7 && <p className="text-[0.9375rem] text-muted">{t('buy.closed_on', { days: open.closed_days.map(day => t('adminui.' + day)).join(', ') })}</p>}
    </div>;
}

function Hours({ shop }) {
    const { t } = useTranslation();
    const rows = shop.times ? Object.entries(shop.times).map(([day, value]) => [t('adminui.' + day), value ? value.from + ' – ' + value.to : t('buy.closed_day')])
        : Object.entries(shop.hours ?? {}).map(([day, value]) => [day === 'Mon-Fri' ? t('adminui.Mon') + '–' + t('adminui.Fri') : t('adminui.' + day), value]);

    return rows.length > 0 && <More bare title={<span className="flex items-center gap-2.5"><Icon name="clock" size={19} className="text-muted" />{t('adminui.hours')}</span>}><Pairs rows={rows} className="text-[0.9375rem]" /></More>;
}

function Contact({ shop, product }) {
    const { t } = useTranslation();

    return <div className="space-y-3">
        <OpenNow open={shop.open} />
        {(shop.address || shop.map_exact) && <p className="flex gap-2.5"><Icon name="pin" size={19} className="mt-0.5 text-muted" /><span className="wrap-anywhere">{shop.address}{shop.map && <> <a data-map className="font-semibold whitespace-nowrap text-brand underline underline-offset-4" href={shop.map} target="_blank" rel="noreferrer">{t(shop.map_exact ? 'buy.show_way' : 'buy.map_search')}</a></>}</span></p>}
        <ShopContact shop={shop} product={product} />
        <Hours shop={shop} />
    </div>;
}

export default function Catalog({ shop, product, products, q, sharing }) {
    const { t } = useTranslation();
    const shopPath = `/shops/${shop.id}`;
    const lastPath = (key, path) => {
        const saved = sessionStorage.getItem(key);
        if (saved && (saved === path || saved.startsWith(path + '?'))) return saved;
        return path;
    };
    useEffect(() => { if (!product) sessionStorage.setItem('catalog-' + shop.id, shopPath + location.search); }, [shop.id, product, q, products?.current_page, shopPath]);

    if (product) {
        const pictured = Boolean(sharing?.pictures?.[0] || product.image_url);

        return <Storefront title={product.name} main="catalog"><main id="catalog" className={wrap + ' pb-14 lg:pt-10'}>
            <article className={'grid gap-x-14 ' + (pictured ? 'lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]' : 'mx-auto max-w-2xl')}>
                {pictured && <div className="-mx-4 sm:mx-0 sm:pt-5 lg:sticky lg:top-24 lg:self-start lg:pt-0"><div className="aspect-[5/4] overflow-hidden bg-white ring-1 ring-line sm:rounded-3xl lg:aspect-square">
                    <ProductImage eager key={product.image_url} url={sharing?.pictures?.[0] ?? product.image_url} backup={product.image_url} name={product.name} fallback={t('home.imageUnavailable')} fit="object-contain" /></div></div>}
                <div className={pictured ? 'pt-4 lg:pt-0' : 'pt-4'}>
                    <Link className={linkClass} href={lastPath('catalog-' + shop.id, shopPath)}><Icon name="store" size={19} />{shop.name}</Link>
                    <h1 className="mt-1 text-3xl leading-tight font-bold wrap-anywhere lg:text-[2.75rem]">{product.name}</h1>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2"><p className="num text-[2.75rem] leading-none lg:text-6xl">{birr(product.price)} <span className="etb">ETB{product.unit === 'kg' && ' / ' + unitName(t, 'kg')}</span></p><Availability value={product.availability} /></div>
                    {product.description && <p className="mt-4 max-w-prose whitespace-pre-line text-muted">{product.description}</p>}
                    {product.availability === 'in_stock' && <div className="mt-6">
                        {shop.open?.open === false ? <Notice data-keep-closed tone="wait">{t('keep.closed')}</Notice>
                            : <><Link data-keep href={`${shopPath}/products/${product.id}/keep`} className={buttonClass + bigClass}><Icon name="hold" />{t('keep.action')}</Link>
                                <p className="mt-2 text-[0.9375rem] text-muted">{t('keep.offer')}</p></>}
                    </div>}
                    <Card className="mt-6"><Contact shop={shop} product={product} /></Card>
                    {sharing && <div className="mt-4"><ShareBox key={product.id} shop={shop} product={product} sharing={sharing} quiet /></div>}
                    <Link className={linkClass + ' mt-4'} href={lastPath('directory-search', '/')}><Icon name="back" size={18} />{t('home.shops')}</Link>
                </div>
            </article>
        </main></Storefront>;
    }

    const pictured = products.data.filter(item => item.image_url), listed = products.data.filter(item => !item.image_url);

    return <Storefront title={shop.name} main="catalog"><main id="catalog" className={wrap + ' pt-4 pb-14 lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-x-12 lg:pt-9'}>
        <div className="lg:sticky lg:top-24 lg:self-start">
            <Link className={linkClass + ' mb-1'} href={lastPath('directory-search', '/')}><Icon name="back" size={18} />{t('home.shops')}</Link>
            {shop.picture && shop.picture_wide && <img data-shop-picture src={shop.picture} alt={shop.name} className="mb-4 aspect-[16/9] w-full rounded-panel bg-white object-cover ring-1 ring-line" />}
            <div className="flex items-center gap-4 lg:block">
                {shop.picture ? !shop.picture_wide && <img data-shop-picture src={shop.picture} alt="" className="size-18 shrink-0 rounded-panel bg-white object-contain ring-1 ring-line lg:size-24" />
                    : <span className="grid size-18 shrink-0 place-items-center rounded-panel deep text-sun lg:size-24"><Icon name="store" size={34} /></span>}
                <h1 className={'min-w-0 text-[1.75rem] leading-[1.1] font-bold wrap-anywhere lg:text-4xl ' + (shop.picture && shop.picture_wide ? '' : 'lg:mt-5')}>{shop.name}</h1></div>
            {shop.description && <p className="mt-3 text-muted">{shop.description}</p>}
            <div className="mt-4 border-t border-line pt-4"><Contact shop={shop} /></div>
        </div>
        <div className="mt-7 lg:mt-1">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 lg:mb-7"><h2 className="text-2xl font-bold lg:text-3xl">{t('catalogui.products')}</h2>
                <form action={shopPath} role="search" className="flex w-full gap-2 sm:w-auto">
                    <input type="search" name="q" maxLength={100} defaultValue={q} aria-label={t('owner.product_name')} placeholder={t('owner.product_name')} className={inputClass + ' min-h-11 sm:w-64'} />
                    <button className={quietClass}><Icon name="search" size={19} /><span className="max-sm:sr-only">{t('directory.find')}</span></button>{q && <Link className={quietClass} href={shopPath} aria-label={t('directory.clear')}><Icon name="close" size={19} /></Link>}
                </form></div>
            {pictured.length > 0 && <ul className={productGrid.replace('lg:grid-cols-4', 'lg:grid-cols-3').replace('xl:grid-cols-5', 'xl:grid-cols-4')}>{pictured.map((item, index) => <li key={item.id}><ListingCard eager={index === 0} product={item} href={`${shopPath}/products/${item.id}`} /></li>)}</ul>}
            {listed.length > 0 && <ul data-price-list className={'divide-y divide-line overflow-hidden rounded-panel bg-white shadow-card ' + (pictured.length ? 'mt-6' : '')}>{listed.map(item => <li key={item.id}>
                <Link href={`${shopPath}/products/${item.id}`} className="flex min-h-16 items-center gap-4 px-4 py-3.5 hover:bg-page sm:px-5">
                    <span className="min-w-0 flex-1"><span className="block text-[1.0625rem] leading-snug font-semibold wrap-anywhere">{item.name}</span>{item.availability !== 'in_stock' && <span className="mt-1 block"><Availability value={item.availability} /></span>}</span>
                    <span className="num shrink-0 text-right text-[1.35rem] leading-none">{birr(item.price)} <span className="etb">ETB{item.unit === 'kg' && ' / ' + unitName(t, 'kg')}</span></span>
                </Link>
            </li>)}</ul>}
            {!products.data.length && <Empty>{t(q ? 'directory.noMatch' : 'home.noProducts')}</Empty>}
            <MarketPager page={products} />
        </div>
    </main></Storefront>;
}
