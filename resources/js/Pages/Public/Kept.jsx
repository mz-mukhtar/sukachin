import { Link, router } from '@inertiajs/react';
import { useEffect } from 'react';
import PublicPage from '../../Components/Public';
import { buttonClass, Card, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { birr, group, unitName } from '../../format';
import { clock } from '../../dates';
import { trimQuantity } from '../../quantity';
import { rememberKeep } from '../../keptItems';

export default function Kept({ keep, token, cancelUrl }) {
    const { t } = useTranslation();
    useEffect(() => { rememberKeep(token); }, [token]);
    const waiting = keep.status === 'kept';
    const what = group(trimQuantity(keep.quantity)) + (keep.unit === 'kg' ? ' ' + unitName(t, 'kg') : '') + ' × ' + keep.product;

    return <PublicPage title="keep.kept_title" back={`/shops/${keep.shop.id}`}>
        <section role="status" data-status={keep.status} className={'rounded-2xl p-5 ' + (waiting ? 'bg-brand text-white' : 'bg-amber-100')}>
            <h2 className="text-2xl font-extrabold">{waiting ? t('keep.come_before', { time: clock(keep.expires) }) : t('keep.status_' + keep.status)}</h2>
            <p className="mt-1 text-lg">{t(waiting ? 'keep.shop_keeping' : 'keep.was_for', { shop: keep.shop.name, what })}</p>
        </section>
        {waiting && <Card className="text-center"><p className="text-muted">{t('keep.say_number')}</p><p className="text-5xl font-extrabold tracking-tight">{keep.code}</p></Card>}
        <Card><dl className="space-y-2">
            {waiting && <div className="flex justify-between gap-3"><dt>{t('keep.pay_there')}</dt><dd className="font-extrabold">{birr((keep.total_minor / 100).toFixed(2))} ETB</dd></div>}
            {keep.shop.address && <div className="flex justify-between gap-3"><dt>{t('keep.where')}</dt><dd className="text-right font-bold">{keep.shop.address}</dd></div>}
        </dl></Card>
        {keep.shop.phone && <a className={buttonClass + ' w-full'} href={'tel:' + keep.shop.phone}>{t('buy.call_shop')}</a>}
        {waiting && <button type="button" data-cancel className={quietClass + ' w-full'} onClick={() => window.confirm(t('keep.cancel_sure')) && router.post(cancelUrl)}>{t('keep.cannot_come')}</button>}
        {!waiting && <Link className={quietClass + ' w-full'} href={`/shops/${keep.shop.id}`}>{t('directory.browse')}</Link>}
    </PublicPage>;
}
