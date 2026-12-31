import { day } from '../../../dates';
import { useState } from 'react';
import BoxChoice, { useBoxChoice } from '../../../Components/BoxChoice';
import MoneyRecovery from '../../../Components/MoneyRecovery';
import AccountLayout from '../../../Components/AccountLayout';
import { ActionForm,Field,Pager,inputClass,quietClass,money } from '../../../Components/Retail';
import { useTranslation } from '../../../hooks/useTranslation';

export function Dates({period,path}) {
    const {t}=useTranslation();
    return <form action={path} className="flex flex-wrap items-end gap-2"><Field label="retail.from" type="date" name="from" defaultValue={period.from} required/><Field label="retail.to" type="date" name="to" defaultValue={period.to} required/><button className={quietClass}>{t('retail.apply')}</button><a className={quietClass} href={path}>{t('retail.today')}</a></form>;
}
function RecordExpense({today,canUseBox,boxes}) {
    const {t}=useTranslation();
    const [source,setSource]=useState(canUseBox && boxes.length?'box':'other'), [box,setBox]=useBoxChoice(boxes);
    const fromBox=source==='box' && box;
    return <ActionForm recoverable path="/shop/expenses" label="retail.record_expense" fixed={{source:fromBox?'box':'other',...(fromBox?{session:box}:{})}}><Field label="retail.expense_title" name="title" required maxLength={120}/><Field label="retail.amount" name="amount" inputMode="decimal" required/><Field label="retail.reason" name="reason" required maxLength={240}/><Field label="retail.business_date" type="date" name="date" defaultValue={today} max={today} required/>
        <label className="block text-sm font-medium">{t('pay.from_where')}<select name="source" className={inputClass} value={fromBox?'box':'other'} onChange={event=>setSource(event.target.value)}>{canUseBox && boxes.length>0 && <option value="box">{t('retail.till')}</option>}<option value="other">{t('pay.bank_or_telebirr')}</option></select></label>
        {fromBox && <BoxChoice boxes={boxes} value={box} onChange={setBox} label="pay.money_comes_from"/>}</ActionForm>;
}
function Reverse({expense,boxes}) {
    const {t}=useTranslation();
    const [box,setBox]=useBoxChoice(boxes);
    const toBox=expense.cash_entry_id!==null;
    return <details><summary className="min-h-11">{t('retail.reverse')}</summary><ActionForm recoverable path={'/shop/expenses/'+expense.id} label="retail.reverse" fixed={toBox && box?{session:box}:{}}><Field name="reason" label="retail.reason" required/>
        {toBox && <BoxChoice boxes={boxes} value={box} onChange={setBox}/>}</ActionForm></details>;
}
export default function Expenses({scopeKey,period,today,records,canRecord,canReverse,canUseBox,boxes}) {
    const {t}=useTranslation();
    return <AccountLayout title="retail.expenses"><MoneyRecovery key={scopeKey} scope={scopeKey} area="expense"><div className="space-y-5">
        {canRecord && <RecordExpense today={today} canUseBox={canUseBox} boxes={boxes}/>}
        <Dates period={period} path="/shop/expenses"/>
        {records.data.map(r=><article key={r.id} className="space-y-1 border-b pb-3 wrap-anywhere"><h2 className="font-semibold">{r.title} · {r.reversal_of?'−':''}{money(r.amount_minor)} ETB</h2><p>#{r.id} · {day(String(r.expense_date).slice(0, 10))} · {r.notes}</p>
            {r.reversal_of && <p>{t('retail.reversal')} #{r.reversal_of}</p>}{r.reversed_by && <p>{t('retail.reversed')} #{r.reversed_by}</p>}
            {canReverse && !r.reversal_of && !r.reversed_by && <Reverse expense={r} boxes={boxes}/>}</article>)}
        {!records.data.length && <p>{t('catalogui.empty')}</p>}<Pager page={records}/>
    </div></MoneyRecovery></AccountLayout>;
}
