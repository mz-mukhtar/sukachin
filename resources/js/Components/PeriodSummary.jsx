import { Link } from '@inertiajs/react';
import { useState } from 'react';
import { birr, group, unitName } from '../format';
import { day, dayOfMonth, monthOf, weekday } from '../dates';
import { useTranslation } from '../hooks/useTranslation';
import { trimQuantity } from '../quantity';
import { Etb, linkClass, Panel, tabClass, trayClass } from './ui';

const amount = minor => (minor < 0 ? '−' : '') + birr((Math.abs(minor) / 100).toFixed(2));
const etb = minor => amount(minor) + ' ETB';
const TABS = ['today', 'week', 'month', 'quarter', 'year'];
const METHODS = { cash: 'bg-forest', telebirr: 'bg-[#5d8f79]', bank: 'bg-[#b9ccc2]' };

/** Bars for each hour, day or month. Point at one, or tab to it, to read its amount above the chart. */
function Bars({ bars, title, label }) {
    const top = Math.max(1, ...bars.map(bar => bar.amount_minor));
    const best = bars.findIndex(bar => bar.amount_minor === top);
    const [picked, setPicked] = useState(null);
    const at = picked ?? best;

    return <Panel title={title} end={at >= 0 && <p aria-hidden="true" className="text-right"><span className="mr-2 text-[0.9375rem] text-muted">{label(bars[at])}</span><Etb className="text-xl">{amount(bars[at].amount_minor)}</Etb></p>}>
        <ul className="mt-2 flex h-48 items-stretch border-b-2 border-line lg:h-64" onMouseLeave={() => setPicked(null)}>{bars.map((bar, index) => <li key={index} className="flex min-w-0 flex-1">
            <button type="button" onMouseEnter={() => setPicked(index)} onFocus={() => setPicked(index)} onBlur={() => setPicked(null)} onClick={() => setPicked(index)} className="flex w-full items-end justify-center px-[8%] outline-offset-0">
                <span className={'block w-full max-w-16 rounded-t-[4px] transition-colors ' + (index === at ? 'bg-brand' : 'bg-brand/30')} style={{ height: bar.amount_minor ? `max(4px, ${Math.round((bar.amount_minor / top) * 100)}%)` : 0 }} /><span className="sr-only">{label(bar)}: {etb(bar.amount_minor)}</span></button></li>)}</ul>
        <ul aria-hidden="true" className="flex pt-1.5">{bars.map((bar, index) => <li key={index} className={'min-w-0 flex-1 truncate text-center text-xs ' + (index === at ? 'font-semibold text-ink' : 'text-muted') + (bars.length > 14 && index % 5 !== 0 && index !== at ? ' max-lg:invisible' : '')}>{label(bar)}</li>)}</ul></Panel>;
}

/** The ready-made periods: what was sold, how that compares, what sold best, how people paid and what was spent. */
export default function PeriodSummary({ summary, long, canSpend }) {
    const { t } = useTranslation();
    const kinds = long ? TABS : TABS.slice(0, 3);
    const when = summary.kind === 'today' ? t('rep.when_today') : summary.kind === 'month' ? monthOf(summary.from)
        : summary.kind === 'quarter' ? `${monthOf(summary.from)} – ${monthOf(summary.to)}` : `${day(summary.from)} – ${day(summary.to)}`;
    const difference = summary.difference_minor;
    const label = bar => bar.hours ?? (summary.kind === 'week' ? t('adminui.' + weekday(bar.from)) : summary.kind === 'month' ? String(dayOfMonth(bar.from)) : monthOf(bar.from));
    const sums = [['rep.profit', summary.profit_minor], ['rep.cost', summary.cost_minor], ['retail.expenses', summary.expenses_minor], ...summary.taken.map(line => ['sum.part_' + line.key, line.minor])].filter(([, value]) => value !== null);
    const bestTop = Math.max(1, ...(summary.best ?? []).map(item => item.total_minor));
    const paid = Object.entries(summary.paid ?? {});
    const paidTotal = Math.max(1, paid.reduce((sum, [, value]) => sum + Math.max(0, value), 0));

    return <div data-summary={summary.kind} className="space-y-4 lg:space-y-5">
        <nav className={trayClass}>{kinds.map(kind => <Link key={kind} data-period={kind} href={'/shop/reports?period=' + kind} aria-current={summary.kind === kind ? 'page' : undefined} preserveScroll
            className={tabClass(summary.kind === kind) + ' whitespace-nowrap'}>{t('rep.' + kind)}</Link>)}</nav>
        {!long && <p className="text-[0.9375rem] text-muted">{t('rep.longer')}</p>}
        <section className="overflow-hidden rounded-3xl deep">
            <div className="grid gap-x-12 gap-y-6 p-5 sm:p-8 lg:grid-cols-[1.3fr_1fr] lg:items-end">
                {summary.sold_minor !== null && <div><h2 className="font-normal text-white/80">{t('rep.sold', { when })}</h2>
                    <p data-sold className="num mt-1 text-[clamp(2.6rem,14.2vw,3.75rem)] leading-none wrap-anywhere sm:text-7xl">{amount(summary.sold_minor)} <span className="etb">ETB</span></p>
                    <p className={'mt-3 inline-block rounded-full px-3 py-1 text-[0.9375rem] font-medium ' + (difference >= 0 ? 'bg-white/12' : 'bg-berbere-soft text-berbere')}>{t(difference >= 0 ? 'rep.more_than_' + summary.kind : 'rep.less_than_' + summary.kind, { amount: etb(Math.abs(difference)) })}</p></div>}
                {sums.length > 0 && <dl className="divide-y divide-white/15">{sums.map(([key, value]) => <div key={key} className="flex items-baseline justify-between gap-3 py-2.5"><dt className="text-white/80">{t(key)}</dt><dd className="num text-2xl leading-tight">{amount(value)} <span className="etb">ETB</span></dd></div>)}</dl>}
            </div>
        </section>
        {summary.bars && <Bars key={summary.kind} bars={summary.bars} title={t('rep.chart_' + summary.kind)} label={label} />}
        <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
            {summary.best && <Panel title={t('rep.best')}>
                {summary.best.length ? <ol className="space-y-3.5 pt-1">{summary.best.map((item, index) => <li key={index} data-best>
                    <div className="flex items-baseline gap-3"><span className="num w-4 text-lg text-muted">{index + 1}</span><span className="min-w-0 flex-1 wrap-anywhere"><span className="font-semibold">{item.name}</span> <span className="text-sm text-muted">{t('rep.n_sold', { n: group(trimQuantity(item.quantity)) + (item.unit === 'kg' ? ' ' + unitName(t, 'kg') : '') })}</span></span>
                        <Etb className="text-lg">{amount(item.total_minor)}</Etb></div>
                    <div aria-hidden="true" className="mt-1.5 ml-7 h-1.5 rounded-full bg-soft"><div className="h-full rounded-full bg-brand" style={{ width: (item.total_minor / bestTop) * 100 + '%' }} /></div></li>)}</ol> : <p className="text-muted">{t('rep.nothing_sold')}</p>}</Panel>}
            <div className="space-y-4 lg:space-y-5">
                {summary.paid && <Panel title={t('rep.how_paid')}>
                    <div aria-hidden="true" className="mt-1 mb-2 flex h-3 gap-0.5 overflow-hidden rounded-full bg-soft">{paid.filter(([, value]) => value > 0).map(([method, value]) => <span key={method} className={METHODS[method] ?? 'bg-edge'} style={{ width: (value / paidTotal) * 100 + '%' }} />)}</div>
                    <dl className="divide-y divide-line">{paid.map(([method, value]) => <div key={method} className="flex items-baseline justify-between gap-3 py-2.5"><dt className="flex items-center gap-2.5"><span aria-hidden="true" className={'size-3 rounded-sm ' + (METHODS[method] ?? 'bg-edge')} />{t('pay.' + method)}</dt><dd><Etb className="text-lg">{amount(value)}</Etb></dd></div>)}</dl></Panel>}
                {summary.expenses && <Panel title={t('retail.expenses')} end={canSpend && <Link className={linkClass} href="/shop/money">{t('rep.add')}</Link>}>
                    {summary.expenses.length ? <dl className="divide-y divide-line">{summary.expenses.map(row => <div key={row.title} className="flex items-baseline justify-between gap-3 py-2.5"><dt className="min-w-0 wrap-anywhere">{row.title}</dt><dd><Etb className="text-lg">{amount(row.amount_minor)}</Etb></dd></div>)}</dl>
                        : <p className="text-muted">{t('rep.no_expenses')}</p>}</Panel>}
            </div>
        </div>
    </div>;
}
