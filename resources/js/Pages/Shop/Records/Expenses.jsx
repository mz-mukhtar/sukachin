import { day } from '../../../dates';
import { useState } from 'react';
import BoxChoice, { useBoxChoice } from '../../../Components/BoxChoice';
import MoneyRecovery from '../../../Components/MoneyRecovery';
import AccountLayout from '../../../Components/AccountLayout';
import { ActionForm, Field, Pager, inputClass, quietClass, money } from '../../../Components/Retail';
import { Badge, Card, Empty, Etb, Icon, List, More } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export function Dates({ period, path }) {
    const { t } = useTranslation();

    return <form action={path} className="grid grid-cols-2 items-end gap-2.5 sm:flex sm:flex-wrap"><Field label="retail.from" type="date" name="from" defaultValue={period.from} required /><Field label="retail.to" type="date" name="to" defaultValue={period.to} required /><button className={quietClass + ' min-h-12'}>{t('retail.apply')}</button><a className={quietClass + ' min-h-12'} href={path}>{t('retail.today')}</a></form>;
}
function RecordExpense({ today, canUseBox, boxes }) {
    const { t } = useTranslation();
    const [source, setSource] = useState(canUseBox && boxes.length ? 'box' : 'other'), [box, setBox] = useBoxChoice(boxes);
    const fromBox = source === 'box' && box;

    return <ActionForm recoverable path="/shop/expenses" label="retail.record_expense" fixed={{ source: fromBox ? 'box' : 'other', ...(fromBox ? { session: box } : {}) }} className="[&>button]:min-h-14 [&>button]:w-full [&>button]:text-lg">
        <Field label="retail.expense_title" name="title" required maxLength={120} />
        <div className="grid grid-cols-2 gap-3"><Field label="retail.amount" name="amount" inputMode="decimal" required /><Field label="retail.business_date" type="date" name="date" defaultValue={today} max={today} required /></div>
        <Field label="retail.reason" name="reason" required maxLength={240} />
        <label className="block text-[0.9375rem] font-semibold">{t('pay.from_where')}<select name="source" className={inputClass + ' mt-1.5 font-normal'} value={fromBox ? 'box' : 'other'} onChange={event => setSource(event.target.value)}>{canUseBox && boxes.length > 0 && <option value="box">{t('retail.till')}</option>}<option value="other">{t('pay.bank_or_telebirr')}</option></select></label>
        {fromBox && <BoxChoice boxes={boxes} value={box} onChange={setBox} label="pay.money_comes_from" />}</ActionForm>;
}
function Reverse({ expense, boxes }) {
    const { t } = useTranslation();
    const [box, setBox] = useBoxChoice(boxes);
    const toBox = expense.cash_entry_id !== null;

    return <More bare title={<span className="text-[0.9375rem] text-muted">{t('retail.reverse')}</span>} className="-mb-2"><ActionForm recoverable path={'/shop/expenses/' + expense.id} label="retail.reverse" fixed={toBox && box ? { session: box } : {}} className="bg-page!"><Field name="reason" label="retail.reason" required />
        {toBox && <BoxChoice boxes={boxes} value={box} onChange={setBox} />}</ActionForm></More>;
}
export default function Expenses({ scopeKey, period, today, records, canRecord, canReverse, canUseBox, boxes }) {
    const { t } = useTranslation();

    return <AccountLayout title="retail.expenses" wide><MoneyRecovery key={scopeKey} scope={scopeKey} area="expense"><div className={'grid items-start gap-6 ' + (canRecord ? 'lg:grid-cols-[23rem_minmax(0,1fr)] lg:gap-8' : '')}>
        {canRecord && <RecordExpense today={today} canUseBox={canUseBox} boxes={boxes} />}
        <div className="min-w-0 space-y-4 wrap-anywhere"><Dates period={period} path="/shop/expenses" />
            {records.data.length > 0 && <Card flush className="px-4 sm:px-5"><List>{records.data.map(r => <li key={r.id}><article className="py-3.5"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-tile bg-soft text-brand"><Icon name={r.reversal_of ? 'undo' : 'bill'} size={20} /></span>
                <div className="min-w-0 flex-1"><h2 className="text-base font-semibold tracking-normal">{r.title}</h2><p className="text-sm text-muted">#{r.id}, {day(String(r.expense_date).slice(0, 10))}, {r.notes}</p>
                    {r.reversal_of && <Badge tone="info" className="mt-1">{t('retail.reversal')} #{r.reversal_of}</Badge>}{r.reversed_by && <Badge tone="wait" className="mt-1">{t('retail.reversed')} #{r.reversed_by}</Badge>}</div>
                <Etb className="text-xl">{r.reversal_of ? '−' : ''}{money(r.amount_minor)}</Etb></div>
                {canReverse && !r.reversal_of && !r.reversed_by && <Reverse expense={r} boxes={boxes} />}</article></li>)}</List></Card>}
            {!records.data.length && <Empty icon="bill">{t('catalogui.empty')}</Empty>}<Pager page={records} /></div>
    </div></MoneyRecovery></AccountLayout>;
}
