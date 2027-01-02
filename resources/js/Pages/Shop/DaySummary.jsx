import { Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../Components/AccountLayout';
import Switch from '../../Components/Switch';
import { send } from '../../Components/Retail';
import { Card, linkClass, List, Notice, Row, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { birr } from '../../format';
import { day as writeDay } from '../../dates';

const amount = minor => (minor < 0 ? '−' : '') + birr((Math.abs(minor) / 100).toFixed(2));
const etb = minor => amount(minor) + ' ETB';

export default function DaySummary({ figures, day, isToday, sendEvening }) {
    const { t } = useTranslation();
    const [on, setOn] = useState(sendEvening);
    const counting = usePage().props.tools?.cash !== false;
    const change = async wanted => {
        setOn(wanted);
        try { await send('/shop/summary/setting', { send: wanted }); } catch { setOn(!wanted); }
    };
    const todo = [
        ...figures.missing.map(row => ({ key: 'missing' + row.name, icon: 'alert', title: t('sum.missing', { amount: etb(row.missing_minor) }), detail: t('sum.counted', { name: row.name, amount: etb(row.counted_minor) }), href: '/shop/sales/cash', warn: true })),
        figures.check > 0 && { key: 'check', icon: 'shield', title: t('sum.check', { n: figures.check }), detail: t('sum.check_detail'), href: '/shop/payments' },
        figures.low > 0 && { key: 'low', icon: 'layers', title: t('sum.low', { name: figures.low_first }), detail: figures.low > 1 ? t('sum.low_more', { n: figures.low - 1 }) : '', href: '/shop/alerts' },
        figures.kept > 0 && { key: 'kept', icon: 'hold', title: t('keep.waiting', { n: figures.kept }), detail: '', href: '/shop/kept' },
        figures.open && { key: 'open', icon: 'cash', title: t('sum.open'), detail: '', href: '/shop/sales/cash', warn: true },
    ].filter(Boolean);
    const difference = figures.difference_minor;

    return <AccountLayout title="sum.title">
        <div className="space-y-4">
            <section data-sum className="overflow-hidden rounded-3xl deep"><div className="p-5 sm:p-8">
                <p className="text-white/80">{t('sum.sold_on', { date: writeDay(day) })}</p>
                <p className="num mt-1 text-[clamp(2.6rem,14.2vw,3.75rem)] leading-none wrap-anywhere sm:text-7xl">{amount(figures.sold_minor)} <span className="etb">ETB</span></p>
                <p className="mt-3 text-white/80">{t(difference >= 0 ? 'rep.more_than_today' : 'rep.less_than_today', { amount: etb(Math.abs(difference)) })}</p>
                {figures.profit_minor !== null && <p className="mt-5 flex items-baseline justify-between border-t border-white/15 pt-4"><span className="text-white/80">{t('rep.profit')}</span><strong className="num text-3xl leading-none">{amount(figures.profit_minor)} <span className="etb">ETB</span></strong></p>}
                {figures.taken.length > 0 && <dl data-taken className="mt-3 space-y-1.5 text-[0.9375rem]">{figures.taken.map(line => <div key={line.key} className="flex items-baseline justify-between gap-3"><dt className="text-white/70">{t('sum.part_' + line.key)}</dt><dd className="num whitespace-nowrap">{amount(-line.minor)}</dd></div>)}</dl>}
            </div></section>
            {todo.length > 0 ? <Card flush className="px-4 sm:px-5"><List>{todo.map(item => <li key={item.key}><Link href={item.href} className="-mx-2 block rounded-control px-2 hover:bg-page"><Row icon={item.icon} tone={item.warn ? 'bad' : 'wait'} title={item.title} detail={item.detail} go /></Link></li>)}</List></Card>
                : <Notice as="p" tone="good">{t('sum.all_fine')}</Notice>}
            <Card>
                <Switch name="send_evening" label={t('sum.send')} checked={on} onChange={change} />
                <p className="text-[0.9375rem] text-muted">{t(!on ? 'msg.off' : counting ? 'sum.after_closing' : 'sum.at_closing')}</p>
                <Link className={linkClass} href="/shop/alerts">{t('msg.tell_this_phone')}</Link>
            </Card>
            {!isToday && <Link className={quietClass + ' w-full'} href="/shop/summary">{t('rep.when_today')}</Link>}
        </div>
    </AccountLayout>;
}
