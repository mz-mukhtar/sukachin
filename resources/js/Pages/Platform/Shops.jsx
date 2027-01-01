import { Link } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { Badge, buttonClass, Card, Cloth, Empty, Icon, iconClass, inputClass, List, linkClass, More, quietClass, tabClass, trayClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { day } from '../../dates';

export const stateTone = state => ({ ended: 'bad', paused: 'bad', waiting: 'wait', pending: 'wait' })[state] ?? 'good';

export default function Shops({ shops, filters, waitingRequests }) {
    const { t } = useTranslation();
    const path = '/platform/shops';
    const active = filters.q || filters.status || filters.readiness;

    return <AccountLayout title="adminui.shops_title" wide actions={<Link href={path + '/create'} className={buttonClass}><Icon name="plus" size={20} />{t('adminui.create_shop')}</Link>}>
        <div className="space-y-4">
            {waitingRequests > 0 && <Link data-waiting-requests href="/platform/requests" className="flex items-center gap-4 rounded-panel bg-sun-soft p-4 ring-1 ring-sun-dark/50 ring-inset hover:bg-sun/40 sm:p-5"><Icon name="phone" size={28} />
                <span className="flex-1"><span className="block text-xl leading-snug font-bold">{t('adminui.want_shop', { n: waitingRequests })}</span><span className="block">{t('adminui.call_today')}</span></span><Icon name="next" /></Link>}
            <form action={path} role="search">
                <div className="flex gap-2"><input type="search" name="q" defaultValue={filters.q} maxLength={100} aria-label={t('adminui.shop_name')} placeholder={t('adminui.shop_name')} className={inputClass} />
                    <button className={quietClass + ' shrink-0'}><Icon name="search" size={19} />{t('directory.find')}</button></div>
                <More bare open={filters.status || filters.readiness ? true : undefined} title={<span className="inline-flex items-center gap-2 text-[0.9375rem] text-muted"><Icon name="settings" size={18} />{t('adminui.more_filters')}</span>} inside="grid gap-3 pb-2 sm:grid-cols-2">
                    {[['status', 'adminui.shop_status', ['active', 'pending', 'suspended']], ['readiness', 'adminui.readiness', ['owner_verified', 'awaiting_owner', 'expired_plan', 'invited', 'failed', 'expiring', 'needs_help']]].map(([name, label, values]) =>
                        <label className="min-w-0 text-[0.9375rem] font-semibold" key={name}>{t(label)}<select className={inputClass + ' mt-1.5 font-normal'} name={name} defaultValue={filters[name] ?? ''}>
                            <option value="">{t('adminui.all')}</option>{values.map(value => <option key={value} value={value}>{t((['invited', 'failed', 'expiring'].includes(value) ? 'work.' : value === 'needs_help' ? 'msg.' : 'adminui.') + value)}</option>)}
                        </select></label>)}</More>
            </form>
            <nav className={trayClass + ' max-w-2xl'}>{[['', 'all_shops'], ['needs_help', 'needs_help'], ['active', 'active_shops']].map(([value, key]) => {
                const on = value === 'needs_help' ? filters.readiness === 'needs_help' : value === 'active' ? filters.status === 'active' : !active;
                const href = value === 'needs_help' ? path + '?readiness=needs_help' : value === 'active' ? path + '?status=active' : path;

                return <Link key={key} data-tab={key} href={href} aria-current={on ? 'page' : undefined} className={tabClass(on)}>{t('msg.' + key)}</Link>;
            })}</nav>
            {active && <Link href={path} className={linkClass}><Icon name="close" size={17} />{t('directory.clear')}</Link>}
            {shops.data.length > 0 && <Card flush className="px-4 sm:px-5"><List>{shops.data.map(shop => <li key={shop.id} data-shop={shop.id} className="relative flex items-center gap-4 py-4">
                <span className="block size-12 shrink-0 overflow-hidden rounded-tile"><Cloth name={shop.name} /></span>
                <div className="min-w-0 flex-1"><Link href={shop.url} className="text-lg leading-snug font-semibold wrap-anywhere after:absolute after:inset-0">{shop.name}</Link>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.9375rem] text-muted"><Badge tone={stateTone(shop.state)}>{t('adminui.state_' + shop.state)}</Badge>{shop.plan_state === 'plan_required' && <span>{t('adminui.plan_required')}</span>}{shop.ends && <span>{t(shop.state === 'ended' ? 'adminui.ended_on' : shop.free ? 'adminui.free_until' : 'adminui.ends_on', { date: day(shop.ends) })}</span>}</p></div>
                {shop.phone && <a className={iconClass + ' relative z-1 bg-soft hover:bg-tint'} aria-label={t('adminui.call_owner') + ': ' + shop.name} title={t('adminui.call_owner')} href={'tel:' + shop.phone}><Icon name="phone" size={20} /></a>}
            </li>)}</List></Card>}
            {!shops.data.length && <Empty icon="store">{t(active ? 'directory.noMatch' : 'adminui.empty')}</Empty>}
        </div>
        {shops.last_page > 1 && <nav className="mt-5 flex flex-wrap items-center justify-between gap-3">
            {shops.prev_page_url ? <Link className={quietClass} href={shops.prev_page_url}>{t('home.previous')}</Link> : <span />}
            <span className="text-muted">{t('home.page', { current: shops.current_page, last: shops.last_page })}</span>
            {shops.next_page_url && <Link className={quietClass} href={shops.next_page_url}>{t('home.next')}</Link>}
        </nav>}
    </AccountLayout>;
}
