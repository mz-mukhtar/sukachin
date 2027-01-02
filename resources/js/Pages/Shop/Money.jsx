import { usePage } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../Components/AccountLayout';
import BoxChoice, { useBoxChoice } from '../../Components/BoxChoice';
import MoneyRecovery from '../../Components/MoneyRecovery';
import { ActionForm, money } from '../../Components/Retail';
import { Badge, Chip, Etb, inputClass, More, Notice, Panel } from '../../Components/ui';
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
    const counting = usePage().props.tools?.cash !== false;
    const kinds = WHAT.filter(name => name === 'me' ? canOwner : canExpense);
    const [what, setWhat] = useState(kinds[0]), [source, setSource] = useState(boxes.length ? 'box' : 'other');
    const [box, setBox] = useBoxChoice(boxes), [note, setNote] = useState(''), [date, setDate] = useState(today);
    const mine = what === 'me';
    const from = { source, ...(source === 'box' && box ? { session: box } : {}) };
    const label = t('pay.what_' + what);
    const fixed = mine ? { reason: note || label, ...from } : { title: label, reason: note || label, date: date || today, ...from };

    const word = 'text-[0.9375rem] font-semibold';
    const pick = 'rounded-tile! px-2! whitespace-normal! min-h-13!';

    return <AccountLayout title="pay.money_out" wide={draws.length > 0}><MoneyRecovery key={scopeKey} scope={scopeKey} area="money" done="pay.saved"><div className={draws.length > 0 ? 'grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-8' : ''}>
        <ActionForm recoverable path={mine ? '/shop/money/owner' : '/shop/expenses'} fixed={fixed} label="pay.save" className="space-y-6! [&>button]:min-h-14 [&>button]:w-full [&>button]:text-lg">
            <label className="block text-lg font-semibold">{t('pay.how_much')}<span className="relative mt-2 block"><input className={inputClass + ' num h-20 pr-20 text-5xl'} name="amount" inputMode="decimal" autoComplete="off" required /><span aria-hidden="true" className="absolute inset-y-0 right-4 flex items-center font-normal text-muted">ETB</span></span></label>
            <div><p className={word}>{t('pay.what_for')}</p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">{kinds.map(name => <Chip key={name} data-what={name} className={pick} pressed={what === name} onClick={() => setWhat(name)}>{t('pay.what_' + name)}</Chip>)}</div></div>
            <div><p className={word}>{t('pay.from_where')}</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                    <Chip data-source="box" className={pick} pressed={source === 'box'} disabled={!boxes.length} onClick={() => setSource('box')}>{t('retail.till')}</Chip>
                    <Chip data-source="other" className={pick} pressed={source === 'other'} onClick={() => setSource('other')}>{t('pay.bank_or_telebirr')}</Chip>
                </div></div>
            {source === 'box' && <BoxChoice boxes={boxes} value={box} onChange={setBox} label="pay.money_comes_from" />}
            <label className={'block ' + word}>{t('pay.note_optional')}<input className={inputClass + ' mt-1.5 font-normal'} name="note" maxLength={240} value={note} onChange={event => setNote(event.target.value)} /></label>
            {!mine && <More bare title={<span className="text-[0.9375rem] text-muted">{t('pay.other_day')}</span>}>
                <label className={'block ' + word}>{t('retail.business_date')}<input type="date" name="date" max={today} className={inputClass + ' mt-1.5 font-normal'} value={date} onChange={event => setDate(event.target.value)} /></label></More>}
            <Notice as="p" tone="info" role="status">{counting && t(source === 'box' ? 'pay.box_less' : 'pay.box_same') + ' '}{t(mine ? 'pay.not_expense' : 'pay.is_expense')}</Notice>
        </ActionForm>
        {draws.length > 0 && <Panel title={t('pay.what_me')}><div className="divide-y divide-line">{draws.map(draw => <div key={draw.id} className="space-y-2 py-3">
            <p className="flex items-baseline justify-between gap-3"><span className="min-w-0 wrap-anywhere">{draw.reason}</span><Etb className="text-xl">{money(draw.amount_minor)}</Etb></p>
            {draw.reversed ? <Badge>{t('pay.put_back_done')}</Badge> : <PutBack draw={draw} boxes={boxes} />}
        </div>)}</div></Panel>}
    </div></MoneyRecovery></AccountLayout>;
}
