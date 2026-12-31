import { Link } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { buttonClass, Card, Icon, List, Row } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

export default function Overview({ counts }) {
    const { t } = useTranslation();
    const href = key => '/platform/shops' + (key === 'total' ? '' : ['active','pending','suspended'].includes(key) ? '?status='+key : '?readiness='+key);
    const tone = { pending: 'wait', suspended: 'bad', failed: 'bad', expiring: 'wait', invited: 'info' };
    const icon = { active: 'check', pending: 'clock', suspended: 'close', invited: 'person', failed: 'alert', expiring: 'calendar' };
    const { total, active, ...others } = counts;

    return <AccountLayout title="work.overview" wide actions={<Link href="/platform/shops/create" className={buttonClass}><Icon name="plus" size={20} />{t('adminui.create_shop')}</Link>}>
        <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.4fr] lg:gap-5">
            <Link href={href('total')} className="platform-metrics group block overflow-hidden rounded-3xl deep"><div className="p-6 sm:p-8"><span className="flex items-center gap-1.5 text-white/80 group-hover:underline">{t('work.total')}<Icon name="next" size={16} /></span><strong className="num mt-1 block text-8xl leading-none">{total}</strong>
                <p className="mt-3 text-lg text-white/80"><span className="num text-white">{active}</span> {t('adminui.active')}</p></div></Link>
            <Card flush className="px-4 sm:px-5"><List>{Object.entries(others).map(([key, n]) => <li key={key}><Link href={href(key)} className="-mx-2 block rounded-control px-2 hover:bg-page"><Row icon={icon[key] ?? 'store'} tone={n ? tone[key] : ''} title={t((['active', 'pending', 'suspended'].includes(key) ? 'adminui.' : 'work.') + key)} end={String(n)} go className={n ? '' : 'text-muted!'} /></Link></li>)}</List></Card>
        </div>
        <p className="mt-4 text-[0.9375rem] text-muted">{t('work.overlap')}</p>
    </AccountLayout>;
}
