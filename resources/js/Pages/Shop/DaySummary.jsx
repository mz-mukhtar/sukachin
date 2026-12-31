import { Link } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../Components/AccountLayout';
import Switch from '../../Components/Switch';
import { send } from '../../Components/Retail';
import { Card, List, Row, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { birr } from '../../format';
import { day as writeDay } from '../../dates';

const etb = minor => (minor < 0 ? '−' : '') + birr((Math.abs(minor) / 100).toFixed(2)) + ' ETB';

export default function DaySummary({ figures, day, isToday, sendEvening }) {
    const { t } = useTranslation();
    const [on, setOn] = useState(sendEvening);
    const change = async wanted => {
        setOn(wanted);
        try { await send('/shop/summary/setting', { send: wanted }); } catch { setOn(!wanted); }
    };
    const todo = [
        ...figures.missing.map(row => ({ key: 'missing' + row.name, title: t('sum.missing', { amount: etb(row.missing_minor) }), detail: t('sum.counted', { name: row.name, amount: etb(row.counted_minor) }), href: '/shop/sales/cash', warn: true })),
        figures.check > 0 && { key: 'check', title: t('sum.check', { n: figures.check }), detail: t('sum.check_detail'), href: '/shop/payments' },
        figures.low > 0 && { key: 'low', title: t('sum.low', { name: figures.low_first }), detail: figures.low > 1 ? t('sum.low_more', { n: figures.low - 1 }) : '', href: '/shop/alerts' },
        figures.kept > 0 && { key: 'kept', title: t('keep.waiting', { n: figures.kept }), detail: '', href: '/shop/kept' },
        figures.open && { key: 'open', title: t('sum.open'), detail: '', href: '/shop/sales/cash', warn: true },
    ].filter(Boolean);
    const difference = figures.difference_minor;

    return <AccountLayout title="sum.title">
        <div className="space-y-4">
            <section data-sum className="rounded-[20px] bg-brand p-4 text-white">
                <p>{t('sum.sold_on', { date: writeDay(day) })}</p>
                <p className="text-4xl font-extrabold tracking-tight">{etb(figures.sold_minor)}</p>
                <p>{t(difference >= 0 ? 'rep.more_than_today' : 'rep.less_than_today', { amount: etb(Math.abs(difference)) })}</p>
                {figures.profit_minor !== null && <p className="mt-3 flex justify-between border-t border-white/30 pt-2"><span>{t('rep.profit')}</span><strong className="text-xl">{etb(figures.profit_minor)}</strong></p>}
            </section>
            {todo.length > 0 ? <Card className="py-1"><List>{todo.map(item => <li key={item.key}><Link href={item.href} className="block"><Row title={item.title} detail={item.detail} className={item.warn ? '!text-red-800' : ''} /></Link></li>)}</List></Card>
                : <p className="text-muted">{t('sum.all_fine')}</p>}
            <Card className="space-y-1">
                <Switch name="send_evening" label={t('sum.send')} checked={on} onChange={change} />
                <p className="text-sm text-muted">{t(on ? 'sum.after_closing' : 'msg.off')}</p>
                <Link className="inline-flex min-h-11 items-center font-semibold underline" href="/shop/alerts">{t('msg.tell_this_phone')}</Link>
            </Card>
            {!isToday && <Link className={quietClass + ' w-full'} href="/shop/summary">{t('rep.when_today')}</Link>}
        </div>
    </AccountLayout>;
}
