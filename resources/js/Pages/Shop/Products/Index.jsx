import { birr, group, unitName } from '../../../format';
import { Link, router, usePage } from '@inertiajs/react';
import { visibilityLabel } from '../../../Components/ListingStatus';
import AccountLayout from '../../../Components/AccountLayout';
import { Empty, Errors, filterLabel, Search, Pagination, ProductPicture, buttonClass, quietClass, inputClass } from '../../../Components/Catalog';
import { Badge, Icon, iconClass, Notice } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export default function Index({ products, categories, filters, permissions, capacity, shopBlocker, atProductLimit, routes, adding }) {
    const { t } = useTranslation();
    // The owner finds the file import under Shop settings. It is offered here while the list is empty, and to anyone without that page.
    const showImport = permissions.import && (!products.data.length || !usePage().props.navigation?.some(link => link.label === 'adminui.settings'));
    const options = (form, name, fallback, values) => <select name={name} className={inputClass} value={form.data[name] || fallback} onChange={event => form.setData(name, event.target.value)}>{values}</select>;
    const visible = product => !product.archived && product.is_published_publicly && !shopBlocker;
    const seen = product => <Badge tone={visible(product) ? 'good' : 'plain'}>{t(visibilityLabel(product.archived, product.is_published_publicly, shopBlocker))}</Badge>;
    const picture = product => <span className="block size-14 shrink-0 overflow-hidden rounded-tile lg:size-12"><ProductPicture src={product.thumb ?? product.image_url} name={product.name} /></span>;

    // Picking what came in: the same list, and each row opens that product's "Add stock".
    const open = product => adding ? product.url + '/stock' : product.url;

    return <AccountLayout title={adding ? 'product.add_stock' : 'catalogui.products'} wide actions={adding ? <Link className={quietClass + ' max-sm:basis-full!'} data-big-delivery href={routes.receive}><Icon name="into" size={19} />{t('product.big_delivery')}</Link> : <>
        {showImport && <Link className={quietClass} href={routes.import}><Icon name="into" size={19} />{t('catalogui.import')}</Link>}
        {permissions.export && <a className={quietClass} href={routes.export}><Icon name="save" size={19} />{t('catalogui.export')}</a>}
        {permissions.manage && !atProductLimit && <Link className={buttonClass + ' max-sm:order-first max-sm:basis-full!'} href={routes.create}><Icon name="plus" size={20} />{t('catalogui.create_product')}</Link>}</>}>
        <Errors errors={usePage().props.errors} />
        {adding && <p data-pick-stock className="mb-4 text-lg font-semibold">{t('product.pick_for_stock')}</p>}
        {permissions.manage && atProductLimit && <Notice as="p" role="status" className="mb-4">{t('catalogui.capacity')}</Notice>}
        <Search url={routes.index} filters={filters}>{form => <>
            <label className={filterLabel}>{t('catalogui.category')}{options(form, 'category', '', <><option value="">{t('catalogui.all')}</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</>)}</label>
            <label className={filterLabel}>{t('catalogui.status')}{options(form, 'status', 'active', ['active', 'archived', 'published', 'unpublished'].map(status => <option key={status} value={status}>{t(`catalogui.${status}`)}</option>))}</label>
            <label className={filterLabel}>{t('catalogui.sort')}{options(form, 'sort', 'name', ['name', 'sku', 'selling_price', 'created_at'].map(sort => <option key={sort} value={sort}>{t(`catalogui.${sort}`)}</option>))}</label>
        </>}</Search>
        {products.data.length ? <div className="table-wrap"><table className="table max-lg:block">
            <thead className="max-lg:sr-only"><tr>{['name', 'sku', 'category', 'selling_price', 'status'].map(key => <th scope="col" key={key} className={key === 'selling_price' ? 'end' : ''}>{t(`catalogui.${key}`)}</th>)}<th><span className="sr-only">{t('share.button')}</span></th></tr></thead>
            <tbody className="max-lg:block">{products.data.map(product => <tr key={product.id} onClick={event => { if (!event.target.closest('a,button')) router.visit(open(product)); }} className="cursor-pointer max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:px-3 max-lg:py-2.5">
                <td className="max-lg:row-span-2 max-lg:p-0!"><span className="flex items-center gap-3.5">{picture(product)}<span className="min-w-0"><Link href={open(product)} className="font-semibold hover:text-brand hover:underline max-lg:inline-flex max-lg:min-h-8 max-lg:items-center max-lg:text-base max-lg:leading-snug">{product.name}</Link>
                    <span className={'flex items-center gap-1.5 text-sm lg:hidden ' + (visible(product) ? 'text-brand' : 'text-muted')}><span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-current" />{t(visibilityLabel(product.archived, product.is_published_publicly, shopBlocker))}</span></span></span></td>
                <td className="text-muted max-lg:hidden">{product.sku}</td>
                <td className="max-lg:hidden">{product.category_name || '—'}</td>
                <td className="end max-lg:p-0! max-lg:pl-3!"><span className="num text-xl whitespace-nowrap">{birr(product.selling_price)} <span className="etb">ETB / {unitName(t, product.unit)}</span></span></td>
                <td className="max-lg:hidden">{seen(product)}</td>
                <td className="end w-px max-lg:w-auto max-lg:justify-self-end max-lg:p-0!">{!product.archived && !adding && <Link href={product.url + '#share'} data-share-link className={iconClass + ' inline-grid! text-muted hover:text-ink'} title={t('share.button')} aria-label={t('share.button') + ': ' + product.name}><Icon name="share" size={20} /></Link>}</td>
            </tr>)}</tbody></table></div> : <Empty action={permissions.manage && !atProductLimit && !filters.search && <Link className={buttonClass} href={routes.create}>{t('catalogui.create_product')}</Link>} />}
        <div className="flex flex-wrap items-center justify-between gap-x-4"><Pagination links={products.links} />{capacity && <p className="mt-4 text-[0.9375rem] text-muted">{t('catalogui.capacity_label')}: {capacity.used} / {group(capacity.limit)}</p>}</div>
    </AccountLayout>;
}
