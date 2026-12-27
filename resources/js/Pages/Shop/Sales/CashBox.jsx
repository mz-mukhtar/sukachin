import { group } from '../../../format';
import MoneyRecovery from '../../../Components/MoneyRecovery';
import { Link } from '@inertiajs/react';
import AccountLayout from '../../../Components/AccountLayout';
import { ActionForm, Field, Pager, money, quietClass } from '../../../Components/Retail';
import { useTranslation } from '../../../hooks/useTranslation';

export default function CashBox(props) {
    const { t } = useTranslation();
    const { session, drawers, sales } = props;
    const path = '/shop/sales/drawer/';

    return <AccountLayout title="sell.cash_box" wide><MoneyRecovery key={props.scopeKey} scope={props.scopeKey} area="drawer"><div className="space-y-5">
        <p role="status">{t(props.expired ? 'retail.expired' : session ? 'retail.opened' : 'retail.closed')}</p>
        <Link className={quietClass} href="/shop/sales">{t('sell.title')}</Link>
        {props.canManage && <details><summary className="py-3">{t('retail.configure')}</summary>
            <ActionForm path={path+'till.create'} label="retail.configure"><Field label="retail.till" name="name" required maxLength={80}/></ActionForm></details>}
        {drawers?.data.map(s=><details key={s.id} id={s.id===session ? "my-drawer" : undefined} open={s.id===session && location.hash==="#my-drawer" ? true : undefined}><summary className="py-3 font-semibold">{s.till_name} · {t(s.closed_at?'retail.closed':'retail.opened')} · {t('retail.expected')} · {group(s.balance)} ETB</summary>
            <Link className={quietClass} href={path+s.id}>{t('retail.drawer_entries')}</Link>
            {!s.closed_at && props.canMove && ['cash.in','cash.out'].map(kind=><ActionForm recoverable key={kind} path={path+kind} fixed={{session:s.id}} label={kind==='cash.in'?'retail.in':'retail.out'}><Field label="retail.amount" name="amount" required inputMode="decimal" /><Field label="retail.reason" name="reason" required /></ActionForm>)}
            {!s.closed_at && props.canClose && <ActionForm path={path+'cash.close'} fixed={{session:s.id}} label="retail.close"><Field label="retail.counted" name="amount" required inputMode="decimal"/></ActionForm>}
            {s.closed_at && <p>{t('retail.counted')} · {money(s.counted_minor)} ETB · {t('retail.variance')} · {s.variance_minor > 0 && '+'}{money(s.variance_minor)} ETB</p>}
            {s.closed_at && !s.reviewed_at && props.canReview && <ActionForm path={path+'cash.review'} label="retail.review" fixed={{session:s.id}} />}
        </details>)}<Pager page={drawers}/>
        {sales && <section id="history"><h2 className="font-semibold">{t('retail.history')}</h2><Link className={quietClass} href="/shop/sales/history">{t('sell.search_sales')}</Link>{sales.data.map(s=><p key={s.id}><Link className={quietClass} href={'/shop/sales/'+s.id}>{s.number} · {money(s.total_minor)} ETB</Link></p>)}<Pager page={sales}/></section>}
    </div></MoneyRecovery></AccountLayout>;
}
