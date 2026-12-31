import { Link, router } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { Card, Empty, Icon, quietClass, sellClass, tones } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { birr, group, unitName } from '../../format';
import { clock } from '../../dates';
import { trimQuantity } from '../../quantity';

export default function Kept({ items }) {
    const { t } = useTranslation();
    const left = expires => Math.max(0, Math.round((new Date(expires) - Date.now()) / 60000));

    return <AccountLayout title="keep.title" wide intro={items.length ? t('keep.cannot_sell') : undefined}>
        {items.length > 0 && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{items.map(item => { const over = item.status === 'expired'; return <Card key={item.id} data-keep={item.id} flush className="flex flex-col">
            <p className={'flex flex-wrap items-center justify-between gap-2 rounded-t-panel px-4 py-3 ' + (over ? tones.bad : tones.wait)}><span className="num text-4xl leading-none">{item.code}</span>
                <span className="flex items-center gap-1.5 font-semibold"><Icon name="clock" size={18} />{over ? t('keep.time_over') : t('keep.until', { time: clock(item.expires), minutes: left(item.expires) })}</span></p>
            <div className="flex-1 border-t-2 border-dashed border-white p-4"><p className="text-xl leading-snug font-semibold wrap-anywhere">{group(trimQuantity(item.quantity))}{item.unit === 'kg' && ' ' + unitName(t, 'kg')} × {item.product}</p>
                <p className="mt-1 text-muted">{t('keep.for', { name: item.name, total: birr((item.total_minor / 100).toFixed(2)) })}</p></div>
            <div className="grid grid-cols-2 gap-2 p-4 pt-0">
                <Link data-sell-keep href={'/shop/sales?keep=' + item.id} className={sellClass + ' col-span-2'}>{t('keep.sell')}</Link>
                <a className={quietClass} href={'tel:' + item.phone}><Icon name="phone" size={18} />{t('keep.call')}</a>
                <button type="button" data-put-back className={quietClass} onClick={() => window.confirm(t('keep.put_back_sure')) && router.post(`/shop/kept/${item.id}/back`, {}, { preserveScroll: true })}>{t('keep.put_back')}</button>
            </div>
        </Card>; })}</div>}
        {!items.length && <Empty icon="hold">{t('keep.none')}</Empty>}
    </AccountLayout>;
}
