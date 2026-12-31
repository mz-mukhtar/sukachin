import { Link } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import AccountLayout from '../../Components/AccountLayout';
import Switch from '../../Components/Switch';
import { send } from '../../Components/Retail';
import { buttonClass, Card, quietClass } from '../../Components/ui';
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

    return <AccountLayout title="msg.title">
        <div className="space-y-4">
            <Card className="space-y-2">
                {offered && !needsHomeScreen() && <Switch name="phone_messages" label={t('msg.tell_this_phone')} checked={on} disabled={busy} onChange={change} />}
                {needsHomeScreen() && <p data-home-screen className="rounded-xl bg-amber-100 p-3 font-semibold">{t('msg.home_screen')}</p>}
                {!offered && !needsHomeScreen() && <p className="text-muted">{t(publicKey ? 'msg.not_possible' : 'msg.not_set_up')}</p>}
                {problem && <p role="alert" className="font-semibold text-red-800">{t(problem)}</p>}
                <p className="text-sm text-muted">{t(isOwner ? 'msg.owner_gets' : 'msg.staff_get')}</p>
            </Card>
            {summaryUrl && <Link className={quietClass + ' w-full'} href={summaryUrl}>{t('sum.title')}</Link>}
            <h2 className="text-xl font-extrabold">{t('inventory.low_stock')}</h2>
            {low.map(product => <Card key={product.id} data-low={product.id} className="space-y-2">
                <p className="text-xl font-extrabold wrap-anywhere">{product.name}</p>
                <p className="font-bold text-red-800">{t('sell.only_left', { n: group(trimQuantity(product.left)) + (product.unit === 'kg' ? ' ' + unitName(t, 'kg') : '') })}</p>
                {product.addUrl && <Link className={buttonClass + ' w-full'} href={product.addUrl}>{t('msg.bought_more')}</Link>}
            </Card>)}
            {!low.length && <p className="text-muted">{t('msg.nothing_low')}</p>}
            <p className="text-sm text-muted">{t('msg.once')}</p>
        </div>
    </AccountLayout>;
}
