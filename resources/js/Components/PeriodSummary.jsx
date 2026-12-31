import { Link } from '@inertiajs/react';
import { birr, group, unitName } from '../format';
import { day, dayOfMonth, monthOf, weekday } from '../dates';
import { useTranslation } from '../hooks/useTranslation';
import { trimQuantity } from '../quantity';
import { Card } from './ui';

const etb = minor => (minor < 0 ? '−' : '') + birr((Math.abs(minor) / 100).toFixed(2)) + ' ETB';
const TABS = ['today', 'week', 'month', 'quarter', 'year'];

/** The ready-made periods: what was sold, how that compares, what sold best, how people paid and what was spent. */
export default function PeriodSummary({ summary, long, canSpend }) {
    const { t } = useTranslation();
    const kinds = long ? TABS : TABS.slice(0, 3);
    const when = summary.kind === 'today' ? t('rep.when_today') : summary.kind === 'month' ? monthOf(summary.from)
        : summary.kind === 'quarter' ? `${monthOf(summary.from)} – ${monthOf(summary.to)}` : `${day(summary.from)} – ${day(summary.to)}`;
    const difference = summary.difference_minor;
    const label = bar => bar.hours ?? (summary.kind === 'week' ? t('adminui.' + weekday(bar.from)) : summary.kind === 'month' ? String(dayOfMonth(bar.from)) : monthOf(bar.from));
    const top = Math.max(1, ...(summary.bars ?? []).map(bar => bar.amount_minor));
    const sums = [['rep.profit', summary.profit_minor], ['rep.cost', summary.cost_minor], ['retail.expenses', summary.expenses_minor]].filter(([, value]) => value !== null);

    return <div data-summary={summary.kind} className="space-y-5">
        <nav className="flex gap-1.5 overflow-x-auto">{kinds.map(kind => <Link key={kind} data-period={kind} href={'/shop/reports?period=' + kind} aria-current={summary.kind === kind ? 'page' : undefined}
            className={'flex min-h-12 flex-auto items-center justify-center rounded-[14px] px-2 text-[15px] font-bold whitespace-nowrap ' + (summary.kind === kind ? 'bg-ink text-white' : 'bg-soft')}>{t('rep.' + kind)}</Link>)}</nav>
        {!long && <p className="text-sm text-muted">{t('rep.longer')}</p>}
        <section className="rounded-[20px] bg-brand p-4 text-white">
            {summary.sold_minor !== null && <><h2>{t('rep.sold', { when })}</h2>
                <p data-sold className="text-4xl font-extrabold tracking-tight">{etb(summary.sold_minor)}</p>
                <p className="text-[15px]">{t(difference >= 0 ? 'rep.more_than_' + summary.kind : 'rep.less_than_' + summary.kind, { amount: etb(Math.abs(difference)) })}</p></>}
            <dl className="mt-3">{sums.map(([key, value]) => <div key={key} className="flex justify-between gap-2 border-t border-white/30 py-2"><dt>{t(key)}</dt><dd className="text-xl font-extrabold">{etb(value)}</dd></div>)}</dl>
        </section>
        {summary.bars && <Card><h2 className="font-extrabold">{t('rep.chart_' + summary.kind)}</h2>
            <ul className="mt-3 flex h-36 items-end gap-1">{summary.bars.map((bar, index) => <li key={index} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center">
                <span className="block rounded-t-md bg-brand" style={{ height: `${Math.round((bar.amount_minor / top) * 100)}%` }} title={etb(bar.amount_minor)} />
                <span className="mt-1 block truncate text-xs text-muted">{label(bar)}</span><span className="sr-only">{etb(bar.amount_minor)}</span></li>)}</ul></Card>}
        {summary.best && <Card><h2 className="font-extrabold">{t('rep.best')}</h2>
            {summary.best.length ? <ol className="divide-y divide-line">{summary.best.map((item, index) => <li key={index} data-best className="flex items-center gap-3 py-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-tint font-extrabold">{index + 1}</span>
                <span className="min-w-0 flex-1 wrap-anywhere"><span className="block font-bold">{item.name}</span><span className="block text-sm text-muted">{t('rep.n_sold', { n: group(trimQuantity(item.quantity)) + (item.unit === 'kg' ? ' ' + unitName(t, 'kg') : '') })}</span></span>
                <strong className="shrink-0">{etb(item.total_minor)}</strong></li>)}</ol> : <p className="text-muted">{t('rep.nothing_sold')}</p>}</Card>}
        {summary.paid && <Card><h2 className="font-extrabold">{t('rep.how_paid')}</h2>
            <dl>{Object.entries(summary.paid).map(([method, value]) => <div key={method} className="flex justify-between gap-2 py-1"><dt>{t('pay.' + method)}</dt><dd className="font-bold">{etb(value)}</dd></div>)}</dl></Card>}
        {summary.expenses && <Card><div className="flex items-center justify-between gap-2"><h2 className="font-extrabold">{t('retail.expenses')}</h2>{canSpend && <Link className="inline-flex min-h-11 items-center font-bold underline" href="/shop/expenses">{t('rep.add')}</Link>}</div>
            {summary.expenses.length ? <dl>{summary.expenses.map(row => <div key={row.title} className="flex justify-between gap-2 py-1"><dt className="min-w-0 wrap-anywhere">{row.title}</dt><dd className="shrink-0 font-bold">{etb(row.amount_minor)}</dd></div>)}</dl>
                : <p className="text-muted">{t('rep.no_expenses')}</p>}</Card>}
    </div>;
}
