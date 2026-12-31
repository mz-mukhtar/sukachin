import { Link } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { quietClass, sellClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { day } from '../../dates';

export const stateStyle = state => ({ ended: 'bg-red-50 text-red-800', paused: 'bg-red-50 text-red-800', waiting: 'bg-amber-100', pending: 'bg-amber-100' })[state] ?? 'bg-tint';

export default function Shops({ shops, filters, waitingRequests }) {
    const { t } = useTranslation();
    const path = '/platform/shops';
    const active = filters.q || filters.status || filters.readiness;

    return <AccountLayout title="adminui.shops_title">
        <div className="space-y-3">
            <Link href={path + '/create'} className={sellClass + ' w-full'}>{t('adminui.new_shop')}</Link>
            <form action={path} role="search" className="space-y-2">
                <div className="flex gap-2"><input type="search" name="q" defaultValue={filters.q} maxLength={100} aria-label={t('adminui.shop_name')} placeholder={t('adminui.shop_name')} className="market-input !mt-0 min-w-0 flex-1" />
                    <button className="market-action bg-emerald-950 text-white">{t('directory.find')}</button></div>
                <details open={filters.status || filters.readiness ? true : undefined}><summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold underline">{t('adminui.more_filters')}</summary>
                    <div className="grid grid-cols-2 gap-2">{[['status', 'adminui.shop_status', ['active', 'pending', 'suspended']], ['readiness', 'adminui.readiness', ['owner_verified', 'awaiting_owner', 'expired_plan', 'invited', 'failed', 'expiring', 'needs_help']]].map(([name, label, values]) =>
                        <label className="min-w-0 text-sm" key={name}>{t(label)}<select className="market-input" name={name} defaultValue={filters[name] ?? ''}>
                            <option value="">{t('adminui.all')}</option>{values.map(value => <option key={value} value={value}>{t((['invited', 'failed', 'expiring'].includes(value) ? 'work.' : value === 'needs_help' ? 'msg.' : 'adminui.') + value)}</option>)}
                        </select></label>)}</div></details>
            </form>
            <nav className="grid grid-cols-3 gap-2">{[['', 'all_shops'], ['needs_help', 'needs_help'], ['active', 'active_shops']].map(([value, key]) => {
                const on = value === 'needs_help' ? filters.readiness === 'needs_help' : value === 'active' ? filters.status === 'active' : !active;
                const href = value === 'needs_help' ? path + '?readiness=needs_help' : value === 'active' ? path + '?status=active' : path;

                return <Link key={key} data-tab={key} href={href} aria-current={on ? 'page' : undefined} className={'flex min-h-12 items-center justify-center rounded-[14px] px-1 text-center font-bold ' + (on ? 'bg-ink text-white' : 'bg-soft')}>{t('msg.' + key)}</Link>;
            })}</nav>
            {active && <Link href={path} className="inline-flex min-h-11 items-center underline">{t('directory.clear')}</Link>}
            {waitingRequests > 0 && <Link data-waiting-requests href="/platform/requests" className="block rounded-2xl bg-amber-100 p-4">
                <span className="block text-xl font-extrabold">{t('adminui.want_shop', { n: waitingRequests })}</span><span className="block">{t('adminui.call_today')}</span></Link>}
        </div>
        <ul className="mt-3 divide-y divide-line">{shops.data.map(shop => <li key={shop.id} data-shop={shop.id} className="space-y-1.5 py-3">
            <p className="flex flex-wrap items-center justify-between gap-2"><Link href={shop.url} className="inline-flex min-h-11 items-center text-lg font-extrabold underline wrap-anywhere">{shop.name}</Link>
                <span className={'rounded-full px-3 py-1 text-sm font-bold ' + stateStyle(shop.state)}>{t('adminui.state_' + shop.state)}</span></p>
            <p className="text-sm text-muted">{shop.plan ?? t('adminui.plan_required')}{shop.ends && ' · ' + t(shop.state === 'ended' ? 'adminui.ended_on' : shop.free ? 'adminui.free_until' : 'adminui.ends_on', { date: day(shop.ends) })}</p>
            {shop.phone && <a className={quietClass} href={'tel:' + shop.phone}>{t('adminui.call_owner')}</a>}
        </li>)}</ul>
        {!shops.data.length && <p className="my-5">{t(active ? 'directory.noMatch' : 'adminui.empty')}</p>}
        {shops.last_page > 1 && <nav className="mt-5 flex flex-wrap items-center gap-3">
            {shops.prev_page_url && <Link className="market-action border" href={shops.prev_page_url}>{t('home.previous')}</Link>}
            <span>{t('home.page', { current: shops.current_page, last: shops.last_page })}</span>
            {shops.next_page_url && <Link className="market-action border" href={shops.next_page_url}>{t('home.next')}</Link>}
        </nav>}
    </AccountLayout>;
}
