import { group } from '../../../format';
import MoneyRecovery from '../../../Components/MoneyRecovery';
import { Link } from '@inertiajs/react';
import { useState } from 'react';
import { CashSum, Difference } from '../../../Components/CloseBox';
import { useWaiting } from '../../../offlineQueue';
import AccountLayout from '../../../Components/AccountLayout';
import { ActionForm, Field, Pager, money, quietClass } from '../../../Components/Retail';
import { Badge, Etb, Icon, List, More, Notice, Pairs, Panel, Row, tones } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

function Close({ box, sum }) {
    const [counted, setCounted] = useState('');
    const { t } = useTranslation();
    const waiting = useWaiting();
    // A count would miss money for sales this phone has not sent.
    if (waiting.length) return <Notice as="p" role="alert" className="font-semibold">{t('pay.send_before_close')}</Notice>;

    return <ActionForm path="/shop/sales/drawer/cash.close" fixed={{ session: box }} label="retail.close" className="bg-page! [&>button]:min-h-14 [&>button]:w-full [&>button]:text-lg">
        <Field label="retail.counted" name="amount" required inputMode="decimal" value={counted} onChange={event => setCounted(event.target.value)} />
        <Difference expected={sum.expected} counted={counted} />
    </ActionForm>;
}

export default function CashBox(props) {
    const { t } = useTranslation();
    const { session, drawers, sales } = props;
    const path = '/shop/sales/drawer/';

    return <AccountLayout title="sell.cash_box" wide actions={<><Link className={quietClass} href="/shop/sales"><Icon name="sell" size={20} />{t('sell.title')}</Link>
        {props.canMoneyOut && <Link className={quietClass} href="/shop/money"><Icon name="out" size={20} />{t('pay.money_out')}</Link>}</>}><MoneyRecovery key={props.scopeKey} scope={props.scopeKey} area="drawer">
        <div className={'grid items-start gap-5 ' + (sales ? 'xl:grid-cols-[minmax(0,1fr)_24rem]' : 'max-w-4xl')}>
            <div className="space-y-4">
                <p role="status"><Badge tone={props.expired ? 'bad' : session ? 'good' : 'plain'} className="px-3! py-1! text-[0.9375rem]!">{t(props.expired ? 'retail.expired' : session ? 'retail.opened' : 'retail.closed')}</Badge></p>
                {props.canManage && <More title={<span className="flex items-center gap-2.5"><Icon name="plus" size={20} className="text-brand" />{t('retail.configure')}</span>}>
                    <ActionForm path={path + 'till.create'} label="retail.configure" className="border-0! p-0!"><Field label="retail.till" name="name" required maxLength={80} /></ActionForm></More>}
                {drawers?.data.map(s => <More key={s.id} id={s.id === session ? 'my-drawer' : undefined} open={s.id === session && location.hash === '#my-drawer' ? true : undefined}
                    title={<span className="flex items-center gap-3 py-1.5"><span className={'grid size-10 shrink-0 place-items-center rounded-tile ' + (s.closed_at ? tones.plain : tones.good)}><Icon name="cash" size={20} /></span>
                        <span className="min-w-0 flex-1"><span className="block">{s.till_name}</span><span className="block text-sm font-normal text-muted">{t(s.closed_at ? 'retail.closed' : 'retail.opened')}</span></span>
                        <span className="text-right"><span className="block text-sm font-normal text-muted">{t('retail.expected')}</span><Etb className="text-xl">{group(s.balance)}</Etb></span></span>}>
                    <div className="grid items-start gap-5 border-t border-line pt-3 lg:grid-cols-2 lg:gap-8">
                        <CashSum sum={s.sum} />
                        <div className="space-y-4 lg:pt-2">
                            {!s.closed_at && props.canClose && <Close box={s.id} sum={s.sum} />}
                            {!s.closed_at && props.canMove && <ActionForm recoverable path={path + 'cash.in'} fixed={{ session: s.id }} label="retail.in" className="bg-page!"><div className="grid gap-4 sm:grid-cols-2"><Field label="retail.amount" name="amount" required inputMode="decimal" /><Field label="retail.reason" name="reason" required /></div></ActionForm>}
                            {s.closed_at && <Pairs rows={[[t('retail.counted'), <Etb>{money(s.counted_minor)}</Etb>], [t('retail.variance'), <Etb className={s.variance_minor ? 'text-berbere' : ''}>{s.variance_minor > 0 && '+'}{money(s.variance_minor)}</Etb>]]} />}
                            {s.closed_at && !s.reviewed_at && props.canReview && <ActionForm path={path + 'cash.review'} label="retail.review" fixed={{ session: s.id }} className="border-0! p-0!" />}
                            <Link className={quietClass + ' w-full'} href={path + s.id}><Icon name="list" size={19} />{t('retail.drawer_entries')}</Link>
                        </div>
                    </div>
                </More>)}<Pager page={drawers} />
            </div>
            {sales && <Panel id="history" title={t('retail.history')} end={<Link className="inline-flex min-h-11 items-center font-semibold text-brand hover:underline" href="/shop/sales/history">{t('sell.search_sales')}</Link>}>
                <List className="-mt-1">{sales.data.map(s => <li key={s.id}><Link href={'/shop/sales/' + s.id} className="block"><Row title={s.number} end={money(s.total_minor) + ' ETB'} go className="min-h-12!" /></Link></li>)}</List><Pager page={sales} /></Panel>}
        </div>
    </MoneyRecovery></AccountLayout>;
}
