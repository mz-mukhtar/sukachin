import { Link, router, usePage } from '@inertiajs/react';
import AccountLayout from '../../../Components/AccountLayout';
import { Pager, money } from '../../../Components/Retail';
import { Card, List, Row, buttonClass, inputClass, quietClass } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export default function History({ filters, sales }) {
    const { t } = useTranslation();
    const { errors = {} } = usePage().props;
    const days = Object.entries(Object.groupBy ? Object.groupBy(sales.data, sale => sale.day)
        : sales.data.reduce((all, sale) => ({ ...all, [sale.day]: [...(all[sale.day] || []), sale] }), {}));
    function search(event) {
        event.preventDefault();
        const data = Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value !== ''));
        router.get('/shop/sales/history', data);
    }

    return <AccountLayout title="sell.past"><div className="space-y-4">
        <p className="text-muted">{t('sell.tap_sale')}</p>
        <form key={filters.date + filters.amount} onSubmit={search} className="grid grid-cols-2 items-end gap-2">
            <label className="text-sm font-medium">{t('sell.day')}<input type="date" name="date" defaultValue={filters.date} className={inputClass + ' mt-1 h-11'} /></label>
            <label className="text-sm font-medium">{t('sell.amount')}<input name="amount" inputMode="decimal" defaultValue={filters.amount} className={inputClass + ' mt-1 h-11'} /></label>
            <button className={buttonClass}>{t('sell.find')}</button>
            {(filters.date || filters.amount) && <Link href="/shop/sales/history" className={quietClass}>{t('sell.show_all')}</Link>}
        </form>
        {(errors.date || errors.amount) && <p role="alert" className="rounded-xl bg-red-50 p-3 font-bold text-red-800">{t('retail.invalid')}</p>}
        {days.map(([day, list]) => <section key={day}><h2 className="mb-1 text-lg font-extrabold">{day}</h2>
            <Card className="py-1"><List>{list.map(sale => <li key={sale.id} data-sale={sale.number}><Link href={'/shop/sales/' + sale.id} className="block">
                <Row title={sale.items + (sale.more ? ' ' + t('sell.more_items', { n: sale.more }) : '')} end={money(sale.total_minor) + ' ETB'}
                    detail={<>{sale.time} · {t('sell.cash')} · <span className="whitespace-nowrap">{sale.number}</span>
                        {sale.refunded_minor > 0 && <span className="block font-semibold text-red-800">{t('sell.given_back')}: {money(sale.refunded_minor)} ETB</span>}</>} />
            </Link></li>)}</List></Card>
        </section>)}
        {!sales.data.length && <p role="status" className="py-6 text-center text-muted">{t('sell.no_sales')}</p>}
        <Pager page={sales} />
    </div></AccountLayout>;
}
