import { group } from '../../format';
import { Link } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { buttonClass, quietClass } from '../../Components/Catalog';
import { useTranslation } from '../../hooks/useTranslation';

/** A new shop's first day. Each step ticks off by itself. */
function Steps({ steps, create, sell }) {
    const { t } = useTranslation();
    const done = [steps.shop, steps.product, false];
    const next = done.indexOf(false);
    const rows = [['buy.step_shop', steps.page], ['buy.step_product', create], ['buy.step_sale', steps.product ? sell : null]];

    return <section data-steps className="space-y-2">
        <h2 className="text-xl font-extrabold">{t('buy.get_ready')}</h2>
        <p className="text-muted">{t('buy.steps_done', { n: done.filter(Boolean).length })}</p>
        <ol className="space-y-2">{rows.map(([key, url], index) => <li key={key} className={'flex items-center gap-3 rounded-2xl p-3 ' + (index === next ? 'bg-amber-100' : 'bg-soft')}>
            <span aria-hidden="true" className={'grid size-9 shrink-0 place-items-center rounded-full font-extrabold ' + (done[index] ? 'bg-brand text-white' : 'bg-white')}>{done[index] ? '✓' : index + 1}</span>
            <span className="min-w-0 flex-1"><span className="block font-bold">{t(key)}</span><span className="block text-sm text-muted">{t(key + '_help')}</span></span>
            {!done[index] && url && <Link className="inline-flex min-h-11 items-center font-bold underline" href={url}>{t('buy.do_it')}</Link>}
        </li>)}</ol>
    </section>;
}

export default function Home({ lateToSee,  expired, catalog, capacity, actions, atProductLimit, metrics, steps, kept, summaryUrl }) {
    const { t } = useTranslation();
    const firstProduct = catalog?.products === 0 && actions.create;
    return <AccountLayout title="owner.home" wide>
        <div className="daily-actions space-y-4">
            {steps && <Steps steps={steps} create={actions.create} sell={actions.sell} />}
            {kept && <Link data-kept-link href={kept.url} className="block rounded-2xl bg-amber-100 p-3 text-lg font-extrabold text-ink">{t('keep.waiting', { n: kept.count })}</Link>}{firstProduct && <p>{t('owner.first_product')}</p>}
            {lateToSee > 0 && <Link data-late-to-see href="/shop/offline" className="block rounded-2xl bg-amber-100 p-3 text-lg font-extrabold text-ink">{t('pay.late_to_see', { n: lateToSee })}</Link>}
            {expired && <p role="status">{t('owner.read_only')}</p>}
            {atProductLimit && <p role="status">{t('catalogui.capacity')}</p>}
            {!expired && !atProductLimit && !actions.create && <p>{t('owner.catalog_read')}</p>}
            <div className="daily-grid">
                {firstProduct && <Link href={actions.create} className={buttonClass}>{t('catalogui.create_product')}</Link>}
                {actions.sell && !firstProduct && <Link href={actions.sell} className={buttonClass}>{t('owner.sell')}</Link>}
                {actions.receive && <Link href={actions.receive} className={!firstProduct && !actions.sell ? buttonClass : quietClass}>{t('inventory.receive')}</Link>}
                {actions.stock && <Link href={actions.stock} className={quietClass}>{t('owner.check_stock')}</Link>}
                {actions.money && <Link href={actions.money} className={quietClass}>{t('pay.money_out')}</Link>}
                {actions.today && <Link href={actions.today} className={quietClass}>{t('retail.today')}</Link>}
                {catalog && <Link href={catalog.url} className={quietClass}>{t('catalogui.products')}</Link>}
                {summaryUrl && !steps && <Link data-summary href={summaryUrl} className={quietClass}>{t('sum.title')}</Link>}
            </div>
        </div>
        {Object.keys(metrics).length>0 && <section className="mt-6"><h2 className="market-heading">{t('retail.today')}</h2><dl className="metric-grid">
            {Object.entries(metrics).map(([key,value])=>{const url=key==='to_check'?'/shop/payments':key==='open_drawers'?'/shop/sales/cash':key==='low_stock'?'/shop/inventory?low=1':actions.today;
                return <div className="task-tile" key={key}><dt><Link className="underline" href={url}>{t(({net_sales:'retail.net_sales',low_stock:'inventory.low_stock',to_check:'pay.check_title'})[key] || 'work.'+key)}</Link></dt><dd className="text-xl font-semibold">{key==='net_sales'?group((value/100).toFixed(2))+' ETB':group(value)}</dd></div>;})}
        </dl></section>}
        {catalog && <dl className="mt-8 grid grid-cols-3 gap-2 border-t border-stone-200 pt-5">{['products', 'published', 'categories'].map(key =>
            <div key={key}><dt className="break-words text-sm text-stone-600">{t(key === 'published' ? 'owner.marked' : `catalogui.${key}`)}</dt><dd className="mt-1 text-2xl font-semibold">{catalog[key]}</dd></div>)}</dl>}
        {capacity && <details className="mt-6 border-t border-stone-200"><summary className="min-h-11 cursor-pointer py-3 font-semibold">{t('catalogui.subscription')}</summary>
            <p className="mt-2 text-sm">{t('catalogui.products')}: {capacity.products} / {capacity.product_limit}</p>
            <p className="text-sm">{t('adminui.staff')}: {capacity.staff} / {capacity.staff_limit}</p></details>}
    </AccountLayout>;
}
