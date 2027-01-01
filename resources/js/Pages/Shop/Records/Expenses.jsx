import { day } from '../../../dates';
import { Link } from '@inertiajs/react';
import BoxChoice, { useBoxChoice } from '../../../Components/BoxChoice';
import MoneyRecovery from '../../../Components/MoneyRecovery';
import AccountLayout from '../../../Components/AccountLayout';
import { ActionForm, Field, Pager, quietClass, money } from '../../../Components/Retail';
import { Badge, buttonClass, Card, Empty, Etb, Icon, List, More } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export function Dates({ period, path }) {
    const { t } = useTranslation();

    return <form action={path} className="grid grid-cols-2 items-end gap-2.5 sm:flex sm:flex-wrap"><Field label="retail.from" type="date" name="from" defaultValue={period.from} required /><Field label="retail.to" type="date" name="to" defaultValue={period.to} required /><button className={quietClass + ' min-h-12'}>{t('retail.apply')}</button><a className={quietClass + ' min-h-12'} href={path}>{t('retail.today')}</a></form>;
}
function Reverse({ expense, boxes }) {
    const { t } = useTranslation();
    const [box, setBox] = useBoxChoice(boxes);
    const toBox = expense.cash_entry_id !== null;

    return <More bare title={<span className="text-[0.9375rem] text-muted">{t('retail.reverse')}</span>} className="-mb-2"><ActionForm recoverable path={'/shop/expenses/' + expense.id} label="retail.reverse" fixed={toBox && box ? { session: box } : {}} className="bg-page!"><Field name="reason" label="retail.reason" required />
        {toBox && <BoxChoice boxes={boxes} value={box} onChange={setBox} />}</ActionForm></More>;
}
export default function Expenses({ scopeKey, period, records, canRecord, canReverse, boxes }) {
    const { t } = useTranslation();

    return <AccountLayout title="retail.expenses" wide actions={canRecord && <Link className={buttonClass} data-money-out href="/shop/money"><Icon name="out" size={20} />{t('pay.money_out')}</Link>}><MoneyRecovery key={scopeKey} scope={scopeKey} area="expense">
        <div className="max-w-4xl min-w-0 space-y-4 wrap-anywhere"><Dates period={period} path="/shop/expenses" />
            {records.data.length > 0 && <Card flush className="px-4 sm:px-5"><List>{records.data.map(r => <li key={r.id}><article className="py-3.5"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-tile bg-soft text-brand"><Icon name={r.reversal_of ? 'undo' : 'bill'} size={20} /></span>
                <div className="min-w-0 flex-1"><h2 className="text-base font-semibold tracking-normal">{r.title}</h2><p className="text-sm text-muted">#{r.id}, {day(String(r.expense_date).slice(0, 10))}, {r.notes}</p>
                    {r.reversal_of && <Badge tone="info" className="mt-1">{t('retail.reversal')} #{r.reversal_of}</Badge>}{r.reversed_by && <Badge tone="wait" className="mt-1">{t('retail.reversed')} #{r.reversed_by}</Badge>}</div>
                <Etb className="text-xl">{r.reversal_of ? '−' : ''}{money(r.amount_minor)}</Etb></div>
                {canReverse && !r.reversal_of && !r.reversed_by && <Reverse expense={r} boxes={boxes} />}</article></li>)}</List></Card>}
            {!records.data.length && <Empty icon="bill">{t('catalogui.empty')}</Empty>}<Pager page={records} /></div>
    </MoneyRecovery></AccountLayout>;
}
