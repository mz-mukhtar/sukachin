import { Link, router } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { bigClass, buttonClass, Card, Icon, Notice, Panel, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { stamp } from '../../dates';

export default function Sent({ message, totals, missed, againUrl, backUrl }) {
    const { t } = useTranslation();

    return <AccountLayout title="msg.messages" back={backUrl}>
        <div className="space-y-5">
            <Card className="wrap-anywhere"><h2 className="text-2xl font-bold">{message.title}</h2><p className="mt-1 text-sm text-muted">{stamp(message.at)}</p><p className="mt-4 whitespace-pre-line">{message.body}</p></Card>
            <Notice as="p" tone={totals.waiting > 0 ? 'info' : 'good'} data-totals className="text-lg! font-semibold">{t('msg.arrived', { n: totals.sent })}{totals.waiting > 0 && ', ' + t('msg.on_way', { n: totals.waiting })}</Notice>
            {totals.waiting > 0 && <button type="button" className={quietClass + ' w-full'} onClick={() => router.reload()}>{t('msg.refresh')}</button>}
            {missed.length > 0 && <Panel title={t('msg.did_not_arrive')}>
                <ul className="divide-y divide-line">{missed.map((row, index) => <li key={index} data-missed className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0"><p className="wrap-anywhere"><Link className="font-semibold hover:underline" href={row.url}>{row.shop}</Link>, {row.owner}</p>
                        <p className="text-sm text-muted">{t(row.channel === 'email' ? 'msg.email' : 'msg.phone')}: {t(row.status === 'no_phone' ? 'msg.not_turned_on' : 'msg.failed')}</p></div>
                    {row.phone && <a className={quietClass} href={'tel:' + row.phone}><Icon name="phone" size={18} />{t('adminui.call_owner')}</a>}
                </li>)}</ul>
                {missed.some(row => row.channel === 'email') && <button type="button" data-again className={quietClass + ' mt-3 w-full'} onClick={() => router.post(againUrl)}>{t('msg.send_again')}</button>}
            </Panel>}
            <Link className={buttonClass + bigClass} href={backUrl}>{t('msg.write_another')}</Link>
        </div>
    </AccountLayout>;
}
