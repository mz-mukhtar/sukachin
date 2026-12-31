import { Link, router } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { buttonClass, Card, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { stamp } from '../../dates';

export default function Sent({ message, totals, missed, againUrl, backUrl }) {
    const { t } = useTranslation();

    return <AccountLayout title="msg.messages">
        <div className="space-y-4">
            <Card className="wrap-anywhere"><h2 className="text-xl font-extrabold">{message.title}</h2><p className="text-sm text-muted">{stamp(message.at)}</p><p className="mt-2 whitespace-pre-line">{message.body}</p></Card>
            <p data-totals className="text-lg font-bold">{t('msg.arrived', { n: totals.sent })}{totals.waiting > 0 && ' · ' + t('msg.on_way', { n: totals.waiting })}</p>
            {totals.waiting > 0 && <button type="button" className={quietClass + ' w-full'} onClick={() => router.reload()}>{t('msg.refresh')}</button>}
            {missed.length > 0 && <section><h2 className="font-extrabold">{t('msg.did_not_arrive')}</h2>
                <ul className="divide-y divide-line">{missed.map((row, index) => <li key={index} data-missed className="space-y-1 py-2">
                    <p className="font-bold wrap-anywhere"><Link className="underline" href={row.url}>{row.shop}</Link> · {row.owner}</p>
                    <p className="text-sm text-muted">{t(row.channel === 'email' ? 'msg.email' : 'msg.phone')}: {t(row.status === 'no_phone' ? 'msg.not_turned_on' : 'msg.failed')}</p>
                    {row.phone && <a className={quietClass} href={'tel:' + row.phone}>{t('adminui.call_owner')}</a>}
                </li>)}</ul>
                {missed.some(row => row.channel === 'email') && <button type="button" data-again className={quietClass + ' mt-2 w-full'} onClick={() => router.post(againUrl)}>{t('msg.send_again')}</button>}
            </section>}
            <Link className={buttonClass + ' w-full'} href={backUrl}>{t('msg.write_another')}</Link>
        </div>
    </AccountLayout>;
}
