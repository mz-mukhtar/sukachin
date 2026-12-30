import { useState } from 'react';
import AccountLayout from '../../Components/AccountLayout';
import BoxChoice, { useBoxChoice } from '../../Components/BoxChoice';
import MoneyRecovery from '../../Components/MoneyRecovery';
import { ActionForm, money } from '../../Components/Retail';
import { Card, Chip, inputClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

const WHAT = ['rent', 'transport', 'food', 'salary', 'me', 'other'];

function PutBack({ draw, boxes }) {
    const { t } = useTranslation();
    const [box, setBox] = useBoxChoice(boxes);
    return <ActionForm recoverable path={'/shop/money/owner/' + draw.id} fixed={{ reason: t('pay.put_back'), ...(draw.from_box && box ? { session: box } : {}) }} label="pay.put_back" className="border-0! p-0!">
        {draw.from_box && <BoxChoice boxes={boxes} value={box} onChange={setBox} />}
    </ActionForm>;
}

/** Money out in one step: a shop expense, or money the owner takes for themselves. */
export default function Money({ scopeKey, boxes, canOwner, canExpense, draws, today }) {
    const { t } = useTranslation();
    const kinds = WHAT.filter(name => name === 'me' ? canOwner : canExpense);
    const [what, setWhat] = useState(kinds[0]), [source, setSource] = useState(boxes.length ? 'box' : 'other');
    const [box, setBox] = useBoxChoice(boxes), [note, setNote] = useState('');
    const mine = what === 'me';
    const from = { source, ...(source === 'box' && box ? { session: box } : {}) };
    const label = t('pay.what_' + what);
    const fixed = mine ? { reason: note || label, ...from } : { title: label, reason: note || label, date: today, ...from };

    return <AccountLayout title="pay.money_out"><MoneyRecovery key={scopeKey} scope={scopeKey} area="money" done="pay.saved"><div className="space-y-4">
        <ActionForm recoverable path={mine ? '/shop/money/owner' : '/shop/expenses'} fixed={fixed} label="pay.save" className="[&>button]:min-h-15 [&>button]:w-full [&>button]:text-xl">
            <label className="block text-lg font-bold">{t('pay.how_much')}<input className={inputClass + ' mt-1 h-16 text-3xl font-extrabold'} name="amount" inputMode="decimal" autoComplete="off" required /></label>
            <p className="text-lg font-bold">{t('pay.what_for')}</p>
            <div className="grid grid-cols-2 gap-2">{kinds.map(name => <Chip key={name} data-what={name} pressed={what === name} onClick={() => setWhat(name)}>{t('pay.what_' + name)}</Chip>)}</div>
            <p className="text-lg font-bold">{t('pay.from_where')}</p>
            <div className="grid grid-cols-2 gap-2">
                <Chip data-source="box" pressed={source === 'box'} disabled={!boxes.length} onClick={() => setSource('box')}>{t('retail.till')}</Chip>
                <Chip data-source="other" pressed={source === 'other'} onClick={() => setSource('other')}>{t('pay.bank_or_telebirr')}</Chip>
            </div>
            {source === 'box' && <BoxChoice boxes={boxes} value={box} onChange={setBox} label="pay.money_comes_from" />}
            <label className="block font-medium">{t('pay.note_optional')}<input className={inputClass + ' mt-1'} name="note" maxLength={240} value={note} onChange={event => setNote(event.target.value)} /></label>
            <p role="status" className="rounded-2xl bg-soft p-3">{t(source === 'box' ? 'pay.box_less' : 'pay.box_same')} {t(mine ? 'pay.not_expense' : 'pay.is_expense')}</p>
        </ActionForm>
        {draws.length > 0 && <Card><h2 className="text-lg font-extrabold">{t('pay.what_me')}</h2>{draws.map(draw => <div key={draw.id} className="space-y-1 border-b border-line py-2">
            <p className="font-bold">{money(draw.amount_minor)} ETB · {draw.reason}</p>
            {draw.reversed ? <p>{t('pay.put_back_done')}</p> : <PutBack draw={draw} boxes={boxes} />}
        </div>)}</Card>}
    </div></MoneyRecovery></AccountLayout>;
}
