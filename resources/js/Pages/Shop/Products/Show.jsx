import { Link, useForm } from '@inertiajs/react';
import { useEffect } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { Errors, ProductPicture } from '../../../Components/Catalog';
import ProductHistory from '../../../Components/ProductHistory';
import ShareBox from '../../../Components/ShareBox';
import StopSelling from '../../../Components/StopSelling';
import Switch from '../../../Components/Switch';
import { group, unitName } from '../../../format';
import { useTranslation } from '../../../hooks/useTranslation';

function Action({ href, title, detail, ...props }) {
    return <Link href={href} className="flex min-h-15 items-center gap-3 py-2" {...props}>
        <span className="min-w-0 flex-1 wrap-anywhere"><span className="block text-[17px] font-bold">{title}</span>{detail && <span className="block text-[15px] text-muted">{detail}</span>}</span>
        <span aria-hidden="true" className="text-2xl text-muted">›</span>
    </Link>;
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

    return <AccountLayout title="catalogui.product_details">
        <div className="space-y-5">
            <Errors errors={publication.errors} />
            <section className="flex items-center gap-4">
                <span className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-soft text-center"><ProductPicture src={product.image_url} name={product.name} /></span>
                <span className="min-w-0 wrap-anywhere">
                    <h2 className="text-xl font-extrabold">{product.name}</h2>
                    <span data-price className="block text-2xl font-extrabold">{price} ETB{product.unit === 'kg' && ' / ' + unitName(t, 'kg')}</span>
                    {stock !== null && <span data-stock className="block text-muted">{t('product.in_shop', { n: stock })}</span>}
                    <span data-state className="block font-semibold text-brand-dark">{t(state)}</span>
                </span>
            </section>

            <section className="divide-y divide-line">
                {publish && <div className="py-1">
                    <Switch name="published" label={t('catalogui.show_buyers')} checked={listing.published} disabled={publication.processing} onChange={show} />
                    {listing.blocker && <p className="pb-2 text-sm">{t('owner.' + listing.blocker)}{listing.settings && <> <Link className="underline" href={listing.settings}>{t('adminui.settings')}</Link></>}</p>}
                </div>}
                {!product.archived && permissions.manage && <Action href={product.edit_url} data-edit title={t('product.change')} detail={t('product.price_now', { price })} />}
                {stockUrl && <Action href={stockUrl} data-add-stock title={t('product.add_stock')} detail={stock !== null ? t('sell.in_stock', { n: stock }) : null} />}
                {correctUrl && <Action href={correctUrl} data-correct title={t('retail.correct_stock')} detail={t('product.correct_help')} />}
                {listing.labelUrl && <Action href={listing.labelUrl} data-qr title={t('product.qr')} detail={t('product.qr_help')} />}
                {listing.needsOrigin && <p className="py-2 text-sm">{t('directory.origin')}</p>}
                {listing.preview && !product.archived && <Action href={listing.preview} title={t('owner.preview')} />}
            </section>

            {share ? <ShareBox key={product.id} shop={share.shop} product={share.product} sharing={share.sharing} described preview />
                : <section id="share" data-share-hidden className="scroll-mt-4 space-y-1 rounded-2xl bg-soft p-4">
                    <h2 className="text-lg font-extrabold">{t('share.title')}</h2>
                    <p>{t(why)}</p>
                    {publish && !listing.published && <Switch name="published_to_share" label={t('catalogui.show_buyers')} checked={false} disabled={publication.processing} onChange={show} />}
                    {!publish && !product.archived && !listing.published && <p>{t('share.ask_publisher')}</p>}
                </section>}

            <ProductHistory history={history} />

            <details className="rounded-[14px] border border-line px-4">
                <summary className="cursor-pointer py-3 font-semibold">{t('product.details')}</summary>
                <div className="space-y-3 pb-4">
                    <dl className="grid grid-cols-[auto_1fr] gap-3 text-sm">
                        {[['sku', product.sku], ['barcode', product.barcode], ['category', product.category_name], ['unit', unitName(t, product.unit)], ['warn_below', product.warn_below]].map(([key, value]) =>
                            <div key={key} className="contents"><dt className="text-stone-600">{t(`catalogui.${key}`)}</dt><dd className="min-w-0 break-words">{value ?? '—'}</dd></div>)}
                    </dl>
                    {product.description && <p className="whitespace-pre-wrap break-words">{product.description}</p>}
                    {product.specifications.length > 0 && <dl>{product.specifications.map(spec =>
                        <div className="flex flex-wrap gap-2 break-all" key={spec.key}><dt>{spec.key}</dt><dd>{spec.value}</dd></div>)}</dl>}
                </div>
            </details>

            {permissions.manage && <StopSelling product={product} />}
            <Link href={indexUrl} className="inline-flex min-h-11 items-center underline">{t('catalogui.products')}</Link>
        </div>
    </AccountLayout>;
}
