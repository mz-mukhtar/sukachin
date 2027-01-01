import { shown } from '../../../dates';
import { Link, router, usePage } from '@inertiajs/react';
import AccountLayout from '../../../Components/AccountLayout';
import { Pager, money } from '../../../Components/Retail';
import { Card, Chip, Empty, Icon, List, More, Notice, Row, buttonClass, inputClass, quietClass } from '../../../Components/ui';
import useWide from '../../../hooks/useWide';
import { useTranslation } from '../../../hooks/useTranslation';

export default function History({ filters, sales }) {
    const { t } = useTranslation();
    const { errors = {} } = usePage().props;
    const wide = useWide();
    const days = Object.entries(Object.groupBy ? Object.groupBy(sales.data, sale => sale.day)
        : sales.data.reduce((all, sale) => ({ ...all, [sale.day]: [...(all[sale.day] || []), sale] }), {}));
    const visit = data => router.get('/shop/sales/history', Object.fromEntries(Object.entries(data).filter(([, value]) => value)));
    function search(event) {
        event.preventDefault();
        visit({ ...Object.fromEntries(new FormData(event.currentTarget)), method: filters.method });
    }

    const icon = { cash: 'cash', telebirr: 'mobile', bank: 'bank' };
    const label = 'min-w-0 text-[0.9375rem] font-semibold';

    const searched = Boolean(filters.date || filters.amount || filters.number);
    const form = <form key={filters.date + filters.amount + filters.number} onSubmit={search} className="grid grid-cols-2 items-end gap-3">
                <label className={label}>{t('sell.day')}<input type="date" name="date" defaultValue={filters.date} className={inputClass + ' mt-1.5 font-normal'} /></label>
                <label className={label}>{t('sell.amount')}<input name="amount" inputMode="decimal" defaultValue={filters.amount} className={inputClass + ' mt-1.5 font-normal'} /></label>
                <label className={label + ' col-span-2'}>{t('sell.receipt_no')}<input name="number" autoComplete="off" defaultValue={filters.number} className={inputClass + ' mt-1.5 font-normal'} /></label>
                <button className={buttonClass + ' last:col-span-2'}><Icon name="search" size={19} />{t('sell.find')}</button>
                {(filters.date || filters.amount || filters.method || filters.number) && <Link href="/shop/sales/history" className={quietClass}>{t('sell.show_all')}</Link>}
            </form>;

    return <AccountLayout title="sell.past" wide><div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-8">
        <div className="min-w-0 space-y-4 lg:sticky lg:top-24">
            <div className="rail lg:mx-0 lg:flex-wrap lg:px-0">{['', 'cash', 'telebirr', 'bank'].map(method => <Chip key={method} data-filter={method} pressed={filters.method === method} onClick={() => visit({ ...filters, method })}>{t(method ? 'pay.' + method : 'sell.all')}</Chip>)}</div>
            {wide ? form : <More open={searched || undefined} title={<span className="flex items-center gap-2.5"><Icon name="search" size={19} className="text-muted" />{t('sell.search_sales')}</span>}>{form}</More>}
            {(errors.date || errors.amount || errors.method) && <Notice as="p" tone="bad" role="alert" className="font-semibold">{t('retail.invalid')}</Notice>}
        </div>
        <div className="min-w-0 space-y-6">
            {days.map(([day, list]) => <section key={day}><h2 className="mb-2 text-lg font-bold">{shown(day)}</h2>
                <Card flush className="px-4 sm:px-5"><List>{list.map(sale => <li key={sale.id} data-sale={sale.number}><Link href={'/shop/sales/' + sale.id} className="-mx-2 block rounded-control px-2 hover:bg-page">
                    <Row icon={icon[sale.method]} title={sale.items + (sale.more ? ' ' + t('sell.more_items', { n: sale.more }) : '')} end={money(sale.total_minor) + ' ETB'}
                        detail={<>{shown(sale.time)}, {t('pay.' + sale.method)}, <span className="whitespace-nowrap">{sale.number}</span>
                            {sale.refunded_minor > 0 && <span className="block font-semibold text-berbere">{t('sell.given_back')}: {money(sale.refunded_minor)} ETB</span>}
                            {(sale.outcome === 'returned' || sale.outcome === 'lost') && <span className="block font-semibold text-berbere">{t('pay.outcome_' + sale.outcome)}</span>}</>} />
                </Link></li>)}</List></Card>
            </section>)}
            {!sales.data.length && <Empty icon="bill" role="status">{t('sell.no_sales')}</Empty>}
            <Pager page={sales} />
        </div>
    </div></AccountLayout>;
}
