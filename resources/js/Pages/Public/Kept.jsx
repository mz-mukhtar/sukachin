import { Link, router } from '@inertiajs/react';
import { useEffect } from 'react';
import PublicPage from '../../Components/Public';
import { bigClass, buttonClass, Card, Etb, Icon, Pairs, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { birr, group, unitName } from '../../format';
import { clock } from '../../dates';
import { trimQuantity } from '../../quantity';
import { rememberKeep } from '../../keptItems';

/** A ticket to show at the shop: until when, and the number to say. */
export default function Kept({ keep, token, cancelUrl }) {
    const { t } = useTranslation();
    useEffect(() => { rememberKeep(token); }, [token]);
    const waiting = keep.status === 'kept';
    const what = group(trimQuantity(keep.quantity)) + (keep.unit === 'kg' ? ' ' + unitName(t, 'kg') : '') + ' × ' + keep.product;

    return <PublicPage title="keep.kept_title" back={`/shops/${keep.shop.id}`}>
        <Card flush className="overflow-hidden">
            <section role="status" data-status={keep.status} className={'p-5 sm:p-7 ' + (waiting ? 'deep' : 'bg-sun-soft')}>
                <h2 className="text-3xl leading-tight font-bold">{waiting ? t('keep.come_before', { time: clock(keep.expires) }) : t('keep.status_' + keep.status)}</h2>
                <p className={'mt-2 text-lg ' + (waiting ? 'text-white/85' : '')}>{t(waiting ? 'keep.shop_keeping' : 'keep.was_for', { shop: keep.shop.name, what })}</p>
            </section>
            {waiting && <>
                <div className="border-b-2 border-dashed border-line px-5 py-7 text-center"><p className="text-muted">{t('keep.say_number')}</p><p className="num mt-1 text-8xl leading-none">{keep.code}</p></div></>}
            <Pairs className="px-5 py-1 sm:px-7" rows={[
                waiting && [t('keep.pay_there'), <Etb className="text-xl">{birr((keep.total_minor / 100).toFixed(2))}</Etb>],
                keep.shop.address && [t('keep.where'), keep.shop.address]]} />
        </Card>
        <div className="mt-4 grid gap-2.5">
            {keep.shop.phone && <a className={buttonClass + bigClass} href={'tel:' + keep.shop.phone}><Icon name="phone" size={20} />{t('buy.call_shop')}</a>}
            {waiting && <button type="button" data-cancel className={quietClass + ' w-full'} onClick={() => window.confirm(t('keep.cancel_sure')) && router.post(cancelUrl)}>{t('keep.cannot_come')}</button>}
            {!waiting && <Link className={quietClass + ' w-full'} href={`/shops/${keep.shop.id}`}>{t('directory.browse')}</Link>}
        </div>
    </PublicPage>;
}
