import { Link } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { Badge, buttonClass, Card, Empty, Icon, quietClass, tabClass, trayClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { clock, day } from '../../dates';

export default function Requests({ tab, requests, counts }) {
    const { t } = useTranslation();

    return <AccountLayout title="adminui.requests" wide>
        <nav className={trayClass + ' mb-5 max-w-2xl'}>{[['new', 'to_call'], ['opened', 'free_now'], ['declined', 'said_no']].map(([value, key]) =>
            <Link key={value} href={'/platform/requests?tab=' + value} aria-current={tab === value ? 'page' : undefined} className={tabClass(tab === value)}>
                {t('adminui.' + key)}{value === 'new' && counts.new ? ' (' + counts.new + ')' : ''}</Link>)}</nav>
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{requests.map(row => <Card as="li" key={row.id} data-request={row.id} className="flex flex-col">
            <p className="text-xl leading-snug font-bold wrap-anywhere">{row.shop}</p>
            <p className="mt-1 wrap-anywhere">{row.name}, {row.phone}</p>
            <p className="mt-3 flex gap-2 text-[0.9375rem] text-muted"><Icon name="pin" size={18} className="mt-0.5" /><span className="wrap-anywhere">{row.place}</span></p>
            <p className="mt-1 mb-4 flex flex-wrap items-center gap-2 text-[0.9375rem] text-muted"><Badge tone="info">{t('apply.' + row.plan)}</Badge>{t('adminui.asked_at', { date: day(row.asked), time: clock(row.asked) })}</p>
            {row.free_until && <p className="mb-4 font-semibold">{t('adminui.free_until', { date: day(row.free_until) })}</p>}
            <div className="mt-auto grid grid-cols-2 gap-2"><a className={quietClass} href={'tel:' + row.phone}><Icon name="phone" size={18} />{t('adminui.call')}</a><Link className={buttonClass} href={row.url}>{t('adminui.open_request')}</Link></div>
        </Card>)}</ul>
        {!requests.length && <Empty icon="phone">{t('adminui.no_requests')}</Empty>}
    </AccountLayout>;
}
