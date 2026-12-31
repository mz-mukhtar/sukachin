import { shown } from '../../../dates';
import { Link, router, usePage } from '@inertiajs/react';
import AccountLayout from '../../../Components/AccountLayout';
import { Pager, money } from '../../../Components/Retail';
import { Card, Chip, List, Row, buttonClass, inputClass, quietClass } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export default function History({ filters, sales }) {
    const { t } = useTranslation();
    const { errors = {} } = usePage().props;
    const days = Object.entries(Object.groupBy ? Object.groupBy(sales.data, sale => sale.day)
        : sales.data.reduce((all, sale) => ({ ...all, [sale.day]: [...(all[sale.day] || []), sale] }), {}));
    const visit = data => router.get('/shop/sales/history', Object.fromEntries(Object.entries(data).filter(([, value]) => value)));
    function search(event) {
        event.preventDefault();
        visit({ ...Object.fromEntries(new FormData(event.currentTarget)), method: filters.method });
    }

    return <AccountLayout title="sell.past"><div className="space-y-4">
        <p className="text-muted">{t('sell.tap_sale')}</p>
        <div className="flex gap-2 overflow-x-auto">{['', 'cash', 'telebirr', 'bank'].map(method => <Chip key={method} data-filter={method} pressed={filters.method === method} onClick={() => visit({ ...filters, method })}>{t(method ? 'pay.' + method : 'sell.all')}</Chip>)}</div>
        <form key={filters.date + filters.amount + filters.number} onSubmit={search} className="grid grid-cols-2 items-end gap-2">
            <label className="text-sm font-medium">{t('sell.day')}<input type="date" name="date" defaultValue={filters.date} className={inputClass + ' mt-1 h-11'} /></label>
            <label className="text-sm font-medium">{t('sell.amount')}<input name="amount" inputMode="decimal" defaultValue={filters.amount} className={inputClass + ' mt-1 h-11'} /></label>
            <label className="col-span-2 text-sm font-medium">{t('sell.receipt_no')}<input name="number" autoComplete="off" defaultValue={filters.number} className={inputClass + ' mt-1 h-11'} /></label>
            <button className={buttonClass}>{t('sell.find')}</button>
            {(filters.date || filters.amount || filters.method || filters.number) && <Link href="/shop/sales/history" className={quietClass}>{t('sell.show_all')}</Link>}
        </form>
        {(errors.date || errors.amount || errors.method) && <p role="alert" className="rounded-xl bg-red-50 p-3 font-bold text-red-800">{t('retail.invalid')}</p>}
        {days.map(([day, list]) => <section key={day}><h2 className="mb-1 text-lg font-extrabold">{day}</h2>
            <Card className="py-1"><List>{list.map(sale => <li key={sale.id} data-sale={sale.number}><Link href={'/shop/sales/' + sale.id} className="block">
                <Row title={sale.items + (sale.more ? ' ' + t('sell.more_items', { n: sale.more }) : '')} end={money(sale.total_minor) + ' ETB'}
                    detail={<>{shown(sale.time)} · {t('pay.' + sale.method)} · <span className="whitespace-nowrap">{sale.number}</span>
                        {sale.refunded_minor > 0 && <span className="block font-semibold text-red-800">{t('sell.given_back')}: {money(sale.refunded_minor)} ETB</span>}
                        {(sale.outcome === 'returned' || sale.outcome === 'lost') && <span className="block font-semibold text-red-800">{t('pay.outcome_' + sale.outcome)}</span>}</>} />
            </Link></li>)}</List></Card>
        </section>)}
        {!sales.data.length && <p role="status" className="py-6 text-center text-muted">{t('sell.no_sales')}</p>}
        <Pager page={sales} />
    </div></AccountLayout>;
}
