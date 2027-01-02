import PeriodSummary from '../../../Components/PeriodSummary';
import { day, stamp } from '../../../dates';
import { Link, usePage } from '@inertiajs/react';
import { group, unitName } from '../../../format';
import AccountLayout from '../../../Components/AccountLayout';
import { Pager, quietClass, money } from '../../../Components/Retail';
import { Card, Etb, Icon, linkClass, List, More, Notice, Panel, Row } from '../../../Components/ui';
import { Dates } from './Expenses';
import { useTranslation } from '../../../hooks/useTranslation';

export default function Reports({ summary, long, canSpend, period, records, totals, units, legacy, canExport, canStock }) {
    const { t } = useTranslation();
    const value = (key, amount) => (key === 'bridge_cost4' ? group((amount / 10000).toFixed(4)) : money(amount));
    const primary = ['net_sales', 'cash_after_refunds', 'gross_profit'];
    // A shop that takes nothing back is not shown refunds, unless some money did go back in this period.
    const plain = usePage().props.tools?.returns === false && !Number(totals.refunds);
    const name = key => t('retail.' + (plain && ['after_refunds', 'cash_after_refunds'].includes(key) ? key.replace('after_refunds', 'plain') : key));
    const listed = Object.entries(totals).filter(([key]) => !plain || !['refunds', 'gross'].includes(key));
    const main = listed.filter(([key]) => primary.includes(key)), rest = listed.filter(([key]) => !primary.includes(key));
    const figures = <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="text-2xl font-bold">{summary ? t('retail.today') : day(period.from) + ' – ' + day(period.to)}</h2>
            <p className="text-[0.9375rem] text-muted">{t('retail.report_cutoff')} {day(period.at.slice(0, 10))} {period.at.slice(11, 16)}</p></div>
            {canExport && <a className={quietClass} href={'/shop/reports/export?' + new URLSearchParams({ from: period.from, to: period.to, snapshot: period.snapshot })}><Icon name="save" size={19} />{t('retail.export')}</a>}</div>
        <Dates period={period} path="/shop/reports" />
        <dl className="grid gap-3 sm:grid-cols-3">{main.map(([key, amount]) => <div key={key} className="rounded-panel bg-tint p-4"><dt className="text-[0.9375rem]">{name(key)}</dt><dd className="mt-1"><Etb className="text-3xl">{value(key, amount)}</Etb></dd></div>)}</dl>
        <div className="grid items-start gap-5 lg:grid-cols-2">
            {rest.length > 0 && <Card flush className="px-4 py-1 sm:px-5"><dl className="divide-y divide-line">{rest.map(([key, amount]) => <div key={key} className="flex items-baseline justify-between gap-4 py-2.5"><dt className="text-[0.9375rem] text-muted">{name(key)}</dt><dd><Etb>{value(key, amount)}</Etb></dd></div>)}</dl></Card>}
            <div className="space-y-5">
                {!!units.length && <Panel title={t('retail.stock_now')} end={canStock && <Link className={linkClass} href="/shop/inventory">{t('inventory.title')}</Link>}><ul className="divide-y divide-line">{units.map(u => <li key={u.unit} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5"><span>{t('retail.available')} <strong className="num text-lg">{group(u.available / 1000)}</strong> {unitName(t, u.unit)} <span className="text-sm text-muted">({t('retail.on_hand')} {group(u.on_hand / 1000)})</span></span>{u.value_cost4 != null && <Etb>{group((u.value_cost4 / 10000).toFixed(2))}</Etb>}</li>)}</ul></Panel>}
                <Notice as="p" tone="info">{t('retail.adjustments_pending')}</Notice>{legacy && <Notice as="p" role="status">{t('retail.legacy_excluded')}</Notice>}
            </div>
        </div>
        {records?.data.length > 0 && <Card flush className="px-4 sm:px-5"><List>{records.data.map(r => { const row = <Row title={r.label || '#' + r.id} detail={t('retail.event_' + r.kind) + ', ' + stamp(r.moment)} end={money(r.amount) + ' ETB'} go={!!r.url} />; return <li key={r.kind + r.id}>{r.url ? <Link className="-mx-2 block rounded-control px-2 hover:bg-page" href={r.url}>{row}</Link> : row}</li>; })}</List></Card>}<Pager page={records} />
    </div>;

    return <AccountLayout title="retail.reports" wide><div className="wrap-anywhere">
        {summary ? <><PeriodSummary summary={summary} long={long} canSpend={canSpend} />
            <More data-all-figures title={t('rep.all_figures')} className="mt-5" inside="border-t border-line pt-5 pb-5">{figures}</More></>
            : <><Link className={linkClass + ' mb-3'} href="/shop/reports"><Icon name="back" size={18} />{t('rep.today')}</Link>{figures}</>}
    </div></AccountLayout>;
}
