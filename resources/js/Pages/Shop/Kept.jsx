import { Link, router } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { buttonClass, Card, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { birr, group, unitName } from '../../format';
import { clock } from '../../dates';
import { trimQuantity } from '../../quantity';

export default function Kept({ items }) {
    const { t } = useTranslation();
    const left = expires => Math.max(0, Math.round((new Date(expires) - Date.now()) / 60000));

    return <AccountLayout title="keep.title">
        <div className="space-y-3">
            {items.map(item => <Card key={item.id} data-keep={item.id} className="space-y-3">
                <p className="flex flex-wrap items-baseline justify-between gap-2"><span className="text-2xl font-extrabold">{item.code}</span>
                    <span className={'rounded-full px-3 py-1 font-bold ' + (item.status === 'expired' ? 'bg-red-50 text-red-800' : 'bg-amber-100')}>
                        {item.status === 'expired' ? t('keep.time_over') : t('keep.until', { time: clock(item.expires), minutes: left(item.expires) })}</span></p>
                <div><p className="text-xl font-bold wrap-anywhere">{group(trimQuantity(item.quantity))}{item.unit === 'kg' && ' ' + unitName(t, 'kg')} × {item.product}</p>
                    <p>{t('keep.for', { name: item.name, total: birr((item.total_minor / 100).toFixed(2)) })}</p></div>
                <Link data-sell-keep href={'/shop/sales?keep=' + item.id} className={buttonClass + ' w-full'}>{t('keep.sell')}</Link>
                <div className="grid grid-cols-2 gap-2">
                    <a className={quietClass} href={'tel:' + item.phone}>{t('keep.call')}</a>
                    <button type="button" data-put-back className={quietClass} onClick={() => window.confirm(t('keep.put_back_sure')) && router.post(`/shop/kept/${item.id}/back`, {}, { preserveScroll: true })}>{t('keep.put_back')}</button>
                </div>
            </Card>)}
            <p className="text-muted">{t(items.length ? 'keep.cannot_sell' : 'keep.none')}</p>
        </div>
    </AccountLayout>;
}
