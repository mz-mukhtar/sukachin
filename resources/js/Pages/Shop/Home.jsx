import { group } from '../../format';
import { Link } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { buttonClass, Card, Icon, List, Notice, Panel, Row, sellClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

/** A new shop's first day. Each step ticks off by itself. */
function Steps({ steps, create, sell }) {
    const { t } = useTranslation();
    const done = [steps.shop, steps.product, false];
    const next = done.indexOf(false);
    const count = done.filter(Boolean).length;
    const rows = [['buy.step_shop', steps.page, !steps.shop], ['buy.step_product', create, !steps.product], ['buy.step_sale', steps.product ? sell : null, !steps.product]];

    return <Card flush data-steps className="overflow-hidden lg:col-span-12">
        <div className="on-dark deep p-5 sm:p-7"><h2 className="text-2xl font-bold lg:text-3xl">{t('buy.get_ready')}</h2>
            <div className="mt-4 flex gap-1.5" aria-hidden="true">{done.map((on, index) => <span key={index} className={'h-2 flex-1 rounded-full ' + (on ? 'bg-sun' : 'bg-white/20')} />)}</div>
            <p className="mt-2 text-white/80">{t('buy.steps_done', { n: count })}</p></div>
        <ol className="grid divide-line max-lg:divide-y lg:grid-cols-3 lg:divide-x">{rows.map(([key, url, help], index) => <li key={key} className={'flex items-start gap-3.5 p-4 sm:p-5 ' + (index === next ? 'bg-sun-soft' : '')}>
            <span aria-hidden="true" className={'num grid size-10 shrink-0 place-items-center rounded-full text-xl ' + (done[index] ? 'bg-brand text-white' : index === next ? 'bg-sun' : 'bg-soft text-muted')}>{done[index] ? <Icon name="check" size={20} weight={3} /> : index + 1}</span>
            <span className="min-w-0 flex-1"><span className={'block text-lg leading-snug font-semibold ' + (done[index] ? 'text-muted' : '')}>{t(key)}</span>{help && <span className="mt-0.5 block text-[0.9375rem] text-muted">{t(key + '_help')}</span>}
                {!done[index] && url && <Link className={(index === next ? buttonClass : 'inline-flex min-h-11 items-center font-semibold underline underline-offset-4') + ' mt-3'} href={url}>{t('buy.do_it')}</Link>}</span>
        </li>)}</ol>
    </Card>;
}

/** Today's money, large, and the one thing people open the app to do. */
function Today({ metrics, actions, firstProduct }) {
    const { t } = useTranslation();
    const sold = metrics.net_sales;

    return <section className="daily-actions on-dark flex flex-col overflow-hidden rounded-3xl deep lg:col-span-8 lg:row-span-2">
        <div className="flex flex-1 flex-col justify-between gap-8 p-6 sm:p-9">
            <div>{sold !== undefined ? <><Link href={actions.today} className="inline-flex min-h-8 items-center gap-1.5 text-white/80 hover:text-white hover:underline">{t('retail.net_sales')}<Icon name="next" size={16} /></Link>
                <p className="num mt-1 text-[clamp(2.6rem,14.2vw,3.75rem)] leading-none wrap-anywhere sm:text-7xl xl:text-8xl">{group((sold / 100).toFixed(2))} <span className="etb">ETB</span></p>
                {metrics.sale_count !== undefined && <p className="mt-3 text-lg text-white/80"><span className="num text-white">{group(metrics.sale_count)}</span> {t('work.sale_count').toLocaleLowerCase()}</p>}</>
                : <p className="max-w-md text-3xl leading-tight font-bold">{t(firstProduct ? 'owner.first_product' : 'retail.today')}</p>}</div>
            <div className="grid gap-2.5 sm:flex sm:flex-wrap">
                {firstProduct && <Link href={actions.create} className={sellClass + ' sm:px-8'}><Icon name="plus" />{t('catalogui.create_product')}</Link>}
                {actions.sell && !firstProduct && <Link href={actions.sell} className={sellClass + ' sm:min-w-52 sm:px-8'}><Icon name="sell" weight={2.3} />{t('owner.sell')}</Link>}
                {actions.today && <Link href={actions.today} className="hidden min-h-14 items-center justify-center gap-2 rounded-control bg-white/12 px-6 font-semibold hover:bg-white/20 sm:flex"><Icon name="chart" size={20} />{t('retail.today')}</Link>}
            </div>
        </div>
    </section>;
}

function Meter({ label, used, limit }) {
    return <div><p className="flex justify-between gap-3 text-[0.9375rem]"><span className="text-muted">{label}</span><span className="font-semibold">{group(used)} / {group(limit)}</span></p>
        <div aria-hidden="true" className="mt-2 h-1 overflow-hidden rounded-full bg-soft"><div className="h-full min-w-1.5 rounded-full bg-brand" style={{ width: Math.min(100, (used / Math.max(1, limit)) * 100) + '%' }} /></div></div>;
}

export default function Home({ lateToSee, expired, catalog, capacity, actions, atProductLimit, metrics, steps, kept, summaryUrl }) {
    const { t } = useTranslation();
    const firstProduct = catalog?.products === 0 && actions.create;
    const waiting = [
        kept && { key: 'kept', icon: 'hold', tone: 'wait', title: t('keep.waiting', { n: kept.count }), href: kept.url, 'data-kept-link': true },
        lateToSee > 0 && { key: 'late', icon: 'clock', tone: 'wait', title: t('pay.late_to_see', { n: lateToSee }), href: '/shop/offline', 'data-late-to-see': true },
        metrics.to_check > 0 && { key: 'to_check', icon: 'shield', tone: 'wait', title: t('pay.check_title'), end: group(metrics.to_check), href: '/shop/payments' },
        metrics.low_stock > 0 && { key: 'low_stock', icon: 'alert', tone: 'bad', title: t('inventory.low_stock'), end: group(metrics.low_stock), href: '/shop/inventory?low=1' },
        metrics.open_drawers > 0 && { key: 'open_drawers', icon: 'cash', title: t('work.open_drawers'), end: group(metrics.open_drawers), href: '/shop/sales/cash' },
    ].filter(Boolean);
    const quick = [
        actions.receive && [actions.receive, 'inventory.receive', 'into'], actions.stock && [actions.stock, 'owner.check_stock', 'layers'], actions.money && [actions.money, 'pay.money_out', 'out'],
        catalog && [catalog.url, 'catalogui.products', 'box'], summaryUrl && !steps && [summaryUrl, 'sum.title', 'bill'],
    ].filter(Boolean);

    return <AccountLayout title="owner.home" wide>
        {atProductLimit && <Notice as="p" role="status" className="mb-4">{t('catalogui.capacity')}</Notice>}
        {!expired && !atProductLimit && !actions.create && <p className="mb-4 text-muted">{t('owner.catalog_read')}</p>}
        <div className="grid gap-4 lg:grid-cols-12 lg:gap-5">
            {steps && <Steps steps={steps} create={actions.create} sell={actions.sell} />}
            <Today metrics={metrics} actions={actions} firstProduct={firstProduct} />
            <Panel title={t('work.attention')} className="lg:col-span-4 lg:row-span-2">
                {waiting.length ? <List className="-mt-1">{waiting.map(({ key, href, icon, tone, title, end, ...marks }) => <li key={key}><Link href={href} {...marks} className="-mx-2 block rounded-control px-2 hover:bg-page"><Row icon={icon} tone={tone} title={title} end={end} go /></Link></li>)}</List>
                    : <div className="flex flex-col items-center gap-3 py-8 text-center text-muted"><span className="grid size-12 place-items-center rounded-full bg-tint text-brand"><Icon name="check" weight={2.6} /></span>{t('sum.all_fine')}</div>}
            </Panel>
            {quick.length > 0 && <nav aria-label={t('work.quick')} className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] lg:col-span-12 lg:gap-5">{quick.map(([href, label, icon]) => <Link key={label} href={href} data-summary={label === 'sum.title' ? true : undefined}
                className="group flex min-h-26 flex-col justify-between gap-3 rounded-panel bg-white shadow-card p-5 leading-tight font-semibold last:odd:col-span-2 hover:bg-page sm:last:odd:col-span-1"><Icon name={icon} size={24} weight={1.6} className="text-muted" />{t(label)}</Link>)}</nav>}
            {catalog && <Card className="lg:col-span-7"><h2 className="text-lg font-bold">{t('work.your_shop')}</h2>
                <dl className="mt-3 grid grid-cols-3 gap-3">{['products', 'published', 'categories'].map(key => <div key={key} className="flex flex-col-reverse justify-end"><dt className="text-[0.9375rem] leading-snug text-muted">{t(key === 'published' ? 'owner.marked' : `catalogui.${key}`)}</dt><dd className="num text-4xl leading-tight">{group(catalog[key])}</dd></div>)}</dl></Card>}
            {capacity && <Card className="lg:col-span-5"><h2 className="text-lg font-bold">{t('catalogui.subscription')}</h2><div className="mt-4 space-y-4">
                <Meter label={t('catalogui.products')} used={capacity.products} limit={capacity.product_limit} /><Meter label={t('adminui.staff')} used={capacity.staff} limit={capacity.staff_limit} /></div></Card>}
        </div>
    </AccountLayout>;
}
