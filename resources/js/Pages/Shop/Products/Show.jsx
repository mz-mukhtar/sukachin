import { Link, useForm } from '@inertiajs/react';
import { useEffect } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { Errors, ProductPicture } from '../../../Components/Catalog';
import ProductHistory from '../../../Components/ProductHistory';
import ShareBox from '../../../Components/ShareBox';
import StopSelling from '../../../Components/StopSelling';
import Switch from '../../../Components/Switch';
import { Badge, Card, More, Pairs, Row } from '../../../Components/ui';
import { group, unitName } from '../../../format';
import { useTranslation } from '../../../hooks/useTranslation';

function Action({ href, title, detail, icon, ...props }) {
    return <Link href={href} className="block px-4 hover:bg-page sm:px-5" {...props}><Row icon={icon} title={title} detail={detail} go /></Link>;
}

export default function Show({ product, listing, permissions, stock, stockUrl, correctUrl, history, share, indexUrl }) {
    const { t } = useTranslation();
    const publication = useForm({});
    // Arriving from the list's "Share": show the button, not wherever the list had been scrolled to.
    useEffect(() => {
        if (location.hash === '#share') requestAnimationFrame(() => document.getElementById('share')?.scrollIntoView());
    }, [product.id]);
    const visible = !product.archived && listing.published && !listing.blocker;
    function show(published) {
        publication.transform(() => ({ published, lock_version: product.lock_version }));
        publication.patch(listing.action, { preserveScroll: true });
    }
    const state = product.archived ? 'product.not_for_sale' : visible ? 'product.buyers_see' : 'product.only_shop';
    const price = group(product.selling_price.replace(/\.00$/, ''));

    const why = product.archived ? 'share.why_stopped' : !listing.published ? 'share.why_hidden' : listing.blocker ? 'owner.' + listing.blocker : 'share.why_hidden';
    const publish = !product.archived && listing.action;

    return <AccountLayout title="catalogui.product_details" back={indexUrl} wide>
        <Errors errors={publication.errors} />
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_24rem] xl:gap-8">
            <div className="min-w-0 space-y-5">
                <Card flush as="div" className="overflow-hidden">
                    <section className="flex items-center gap-4 p-4 sm:gap-7 sm:p-6">
                        <span className="block size-28 shrink-0 overflow-hidden rounded-panel ring-1 ring-line sm:size-48"><ProductPicture src={product.image_url} name={product.name} /></span>
                        <span className="block min-w-0 wrap-anywhere">
                            <h2 className="text-xl leading-tight font-bold sm:text-3xl">{product.name}</h2>
                            <span data-price className="num mt-1.5 block text-3xl leading-none sm:text-5xl">{price} <span className="etb">ETB{product.unit === 'kg' && ' / ' + unitName(t, 'kg')}</span></span>
                            {stock !== null && <span data-stock className="mt-2 block text-muted">{t('product.in_shop', { n: stock })}</span>}
                            <span data-state className="mt-2 block"><Badge tone={visible ? 'good' : product.archived ? 'bad' : 'plain'}>{t(state)}</Badge></span>
                        </span>
                    </section>
                    {publish && <div className="border-t border-line px-4 sm:px-6">
                        <Switch name="published" label={t('catalogui.show_buyers')} checked={listing.published} disabled={publication.processing} onChange={show} />
                        {listing.blocker && <p className="pb-3 text-[0.9375rem] text-muted">{t('owner.' + listing.blocker)}{listing.settings && <> <Link className="font-semibold text-brand underline underline-offset-4" href={listing.settings}>{t('adminui.settings')}</Link></>}</p>}
                    </div>}
                </Card>
                <Card flush className="divide-y divide-line overflow-hidden">
                    {!product.archived && permissions.manage && <Action icon="edit" href={product.edit_url} data-edit title={t('product.change')} detail={t('product.price_now', { price })} />}
                    {stockUrl && <Action icon="into" href={stockUrl} data-add-stock title={t('product.add_stock')} detail={stock !== null ? t('sell.in_stock', { n: stock }) : null} />}
                    {correctUrl && <Action icon="clipboard" href={correctUrl} data-correct title={t('retail.correct_stock')} detail={t('product.correct_help')} />}
                    {listing.labelUrl && <Action icon="scan" href={listing.labelUrl} data-qr title={t('product.qr')} detail={t('product.qr_help')} />}
                    {listing.needsOrigin && <p className="px-4 py-3 text-[0.9375rem] text-muted sm:px-5">{t('directory.origin')}</p>}
                    {listing.preview && !product.archived && <Action icon="store" href={listing.preview} title={t('owner.preview')} />}
                </Card>
                <More title={t('product.details')}>
                    <Pairs className="text-[0.9375rem]" rows={[['sku', product.sku], ['barcode', product.barcode], ['category', product.category_name], ['unit', unitName(t, product.unit)], ['warn_below', product.warn_below]].map(([key, value]) => [t(`catalogui.${key}`), value ?? '—'])} />
                    {product.description && <p className="mt-3 whitespace-pre-wrap break-words">{product.description}</p>}
                    {product.specifications.length > 0 && <Pairs className="mt-3 text-[0.9375rem]" rows={product.specifications.map(spec => [spec.key, spec.value])} />}
                </More>
                <div className="max-lg:hidden"><ProductHistory history={history} /></div>
            </div>
            <div className="min-w-0 space-y-5">
                {share ? <Card as="div"><h2 className="mb-3 text-lg font-bold">{t('share.title')}</h2><ShareBox key={product.id} shop={share.shop} product={share.product} sharing={share.sharing} described preview /></Card>
                    : <Card id="share" data-share-hidden className="scroll-mt-24 space-y-1">
                        <h2 className="text-lg font-bold">{t('share.title')}</h2>
                        <p className="text-muted">{t(why)}</p>
                        {publish && !listing.published && <Switch name="published_to_share" label={t('catalogui.show_buyers')} checked={false} disabled={publication.processing} onChange={show} />}
                        {!publish && !product.archived && !listing.published && <p>{t('share.ask_publisher')}</p>}
                    </Card>}
                <div className="lg:hidden"><ProductHistory history={history} /></div>
                {permissions.manage && <StopSelling product={product} />}
            </div>
        </div>
    </AccountLayout>;
}
