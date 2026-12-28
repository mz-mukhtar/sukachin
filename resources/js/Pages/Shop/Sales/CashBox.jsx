import { group } from '../../../format';
import MoneyRecovery from '../../../Components/MoneyRecovery';
import { Link } from '@inertiajs/react';
import { useState } from 'react';
import { CashSum, Difference } from '../../../Components/CloseBox';
import { useWaiting } from '../../../offlineQueue';
import AccountLayout from '../../../Components/AccountLayout';
import { ActionForm, Field, Pager, money, quietClass } from '../../../Components/Retail';
import { useTranslation } from '../../../hooks/useTranslation';

function Close({ box, sum }) {
    const [counted, setCounted] = useState('');
    const { t } = useTranslation();
    const waiting = useWaiting();
    // A count would miss money for sales this phone has not sent.
    if (waiting.length) return <p role="alert" className="rounded-2xl bg-amber-100 p-3 font-bold">{t('pay.send_before_close')}</p>;

    return <ActionForm path="/shop/sales/drawer/cash.close" fixed={{ session: box }} label="retail.close" className="[&>button]:w-full">
        <Field label="retail.counted" name="amount" required inputMode="decimal" value={counted} onChange={event => setCounted(event.target.value)} />
        <Difference expected={sum.expected} counted={counted} />
    </ActionForm>;
}

export default function CashBox(props) {
    const { t } = useTranslation();
    const { session, drawers, sales } = props;
    const path = '/shop/sales/drawer/';

    return <AccountLayout title="sell.cash_box" wide><MoneyRecovery key={props.scopeKey} scope={props.scopeKey} area="drawer"><div className="space-y-5">
        <p role="status">{t(props.expired ? 'retail.expired' : session ? 'retail.opened' : 'retail.closed')}</p>
        <div className="flex flex-wrap gap-2"><Link className={quietClass} href="/shop/sales">{t('sell.title')}</Link>
            {props.canMoneyOut && <Link className={quietClass} href="/shop/money">{t('pay.money_out')}</Link>}</div>
        {props.canManage && <details><summary className="py-3">{t('retail.configure')}</summary>
            <ActionForm path={path+'till.create'} label="retail.configure"><Field label="retail.till" name="name" required maxLength={80}/></ActionForm></details>}
        {drawers?.data.map(s=><details key={s.id} id={s.id===session ? "my-drawer" : undefined} open={s.id===session && location.hash==="#my-drawer" ? true : undefined}><summary className="py-3 font-semibold">{s.till_name} · {t(s.closed_at?'retail.closed':'retail.opened')} · {t('retail.expected')} · {group(s.balance)} ETB</summary>
            <Link className={quietClass} href={path+s.id}>{t('retail.drawer_entries')}</Link>
            <CashSum sum={s.sum} />
            {!s.closed_at && props.canMove && <ActionForm recoverable path={path+'cash.in'} fixed={{session:s.id}} label="retail.in"><Field label="retail.amount" name="amount" required inputMode="decimal" /><Field label="retail.reason" name="reason" required /></ActionForm>}
            {!s.closed_at && props.canClose && <Close box={s.id} sum={s.sum} />}
            {s.closed_at && <p>{t('retail.counted')} · {money(s.counted_minor)} ETB · {t('retail.variance')} · {s.variance_minor > 0 && '+'}{money(s.variance_minor)} ETB</p>}
            {s.closed_at && !s.reviewed_at && props.canReview && <ActionForm path={path+'cash.review'} label="retail.review" fixed={{session:s.id}} />}
        </details>)}<Pager page={drawers}/>
        {sales && <section id="history"><h2 className="font-semibold">{t('retail.history')}</h2><Link className={quietClass} href="/shop/sales/history">{t('sell.search_sales')}</Link>{sales.data.map(s=><p key={s.id}><Link className={quietClass} href={'/shop/sales/'+s.id}>{s.number} · {money(s.total_minor)} ETB</Link></p>)}<Pager page={sales}/></section>}
    </div></MoneyRecovery></AccountLayout>;
}
