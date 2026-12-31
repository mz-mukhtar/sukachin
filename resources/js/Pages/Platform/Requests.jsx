import { Link } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { buttonClass, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { clock, day } from '../../dates';

export default function Requests({ tab, requests, counts }) {
    const { t } = useTranslation();

    return <AccountLayout title="adminui.requests">
        <nav className="grid grid-cols-3 gap-2">{[['new', 'to_call'], ['opened', 'free_now'], ['declined', 'said_no']].map(([value, key]) =>
            <Link key={value} href={'/platform/requests?tab=' + value} aria-current={tab === value ? 'page' : undefined}
                className={'flex min-h-12 items-center justify-center rounded-[14px] px-1 text-center font-bold ' + (tab === value ? 'bg-ink text-white' : 'bg-soft')}>
                {t('adminui.' + key)}{value === 'new' && counts.new ? ' (' + counts.new + ')' : ''}</Link>)}</nav>
        <ul className="mt-3 divide-y divide-line">{requests.map(row => <li key={row.id} data-request={row.id} className="space-y-2 py-3">
            <p className="text-lg font-extrabold wrap-anywhere">{row.shop}</p>
            <p className="wrap-anywhere">{row.name}, {row.phone}</p>
            <p className="text-sm text-muted wrap-anywhere">{row.place} · {t('apply.' + row.plan)} · {t('adminui.asked_at', { date: day(row.asked), time: clock(row.asked) })}</p>
            {row.free_until && <p className="text-sm font-semibold">{t('adminui.free_until', { date: day(row.free_until) })}</p>}
            <div className="grid grid-cols-2 gap-2"><a className={quietClass} href={'tel:' + row.phone}>{t('adminui.call')}</a><Link className={buttonClass} href={row.url}>{t('adminui.open_request')}</Link></div>
        </li>)}</ul>
        {!requests.length && <p className="py-6 text-muted">{t('adminui.no_requests')}</p>}
    </AccountLayout>;
}
