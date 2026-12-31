import { Link } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import AccountLayout from '../../Components/AccountLayout';
import Switch from '../../Components/Switch';
import { send } from '../../Components/Retail';
import { buttonClass, Card, Empty, Icon, List, Notice, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { group, unitName } from '../../format';
import { trimQuantity } from '../../quantity';
import { current, needsHomeScreen, possible, turnOff, turnOn } from '../../phoneMessages';

export default function Alerts({ low, publicKey, isOwner, summaryUrl }) {
    const { t } = useTranslation();
    const [on, setOn] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
    const offered = Boolean(publicKey) && possible();
    useEffect(() => { current().then(subscription => setOn(Boolean(subscription) && Notification.permission === 'granted')).catch(() => {}); }, []);

    /** The phone only asks for permission because of this tap. */
    async function change(wanted) {
        setBusy(true); setProblem('');
        try {
            if (!wanted) {
                const endpoint = await turnOff();
                if (endpoint) await send('/shop/alerts/phone', { endpoint }, 'DELETE');
                setOn(false);
            } else {
                const subscription = await turnOn(publicKey);
                if (!subscription) { setProblem('msg.not_allowed'); return; }
                const { endpoint, keys } = subscription.toJSON();
                await send('/shop/alerts/phone', { endpoint, p256dh: keys.p256dh, auth: keys.auth });
                setOn(true);
            }
        } catch { setProblem('msg.not_possible'); } finally { setBusy(false); }
    }

    return <AccountLayout title="msg.title" actions={summaryUrl && <Link className={quietClass} href={summaryUrl}><Icon name="bill" size={19} />{t('sum.title')}</Link>}>
        <div className="space-y-5">
            <Card>
                {offered && !needsHomeScreen() && <Switch name="phone_messages" label={t('msg.tell_this_phone')} checked={on} disabled={busy} onChange={change} />}
                {needsHomeScreen() && <Notice as="p" data-home-screen>{t('msg.home_screen')}</Notice>}
                {!offered && !needsHomeScreen() && <p>{t(publicKey ? 'msg.not_possible' : 'msg.not_set_up')}</p>}
                {problem && <Notice as="p" tone="bad" role="alert" className="mt-2">{t(problem)}</Notice>}
                <p className="mt-2 text-[0.9375rem] text-muted">{t(isOwner ? 'msg.owner_gets' : 'msg.staff_get')}</p>
            </Card>
            <section><h2 className="mb-3 text-xl font-bold">{t('inventory.low_stock')}</h2>
                {low.length > 0 && <Card flush className="px-4 sm:px-5"><List>{low.map(product => <li key={product.id} data-low={product.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5">
                    <p className="min-w-48 flex-1"><span className="block font-semibold wrap-anywhere">{product.name}</span>
                        <span className="block text-[0.9375rem] font-medium text-berbere">{t('sell.only_left', { n: group(trimQuantity(product.left)) + (product.unit === 'kg' ? ' ' + unitName(t, 'kg') : '') })}</span></p>
                    {product.addUrl && <Link className={buttonClass} href={product.addUrl}><Icon name="plus" size={19} />{t('msg.bought_more')}</Link>}
                </li>)}</List></Card>}
                {!low.length && <Empty icon="check">{t('msg.nothing_low')}</Empty>}
                <p className="mt-3 text-[0.9375rem] text-muted">{t('msg.once')}</p></section>
        </div>
    </AccountLayout>;
}
