import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import PaymentPhoto from '../../../Components/PaymentPhoto';
import { ActionForm, money, uploadPhoto } from '../../../Components/Retail';
import { Card, inputClass, quietClass } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';
import { chip } from './Index';

const choice = on => 'min-h-14 w-full rounded-2xl px-4 py-2 text-left text-lg font-bold ' + (on ? 'bg-ink text-white' : 'bg-soft text-ink');

export default function Show({ payment, canAnswer, isOwner, photo, boxes, history, canUndo, givenBack }) {
    const { t } = useTranslation();
    const [outcome, setOutcome] = useState(null), [method, setMethod] = useState('cash'), [box, setBox] = useState(boxes[0]?.id), [damaged, setDamaged] = useState(false);
    const [failed, setFailed] = useState(false), [undoing, setUndoing] = useState(false);
    const path = '/shop/payments/' + payment.id;
    const amount = money(payment.amount_minor);
    async function add(file) {
        if (!file) return;
        try { await uploadPhoto(payment.id, file, crypto.randomUUID()); router.reload(); }
        catch { setFailed(true); }
    }
    const outcomes = ['late', 'paid', 'returned', ...(isOwner ? ['lost'] : [])];
    const fixed = outcome === 'paid' ? { outcome, method, ...(method === 'cash' && box ? { session: box } : {}) } : outcome === 'returned' ? { outcome, damaged } : { outcome };

    return <AccountLayout title={payment.status === 'problem' ? 'pay.did_not_arrive' : 'pay.photo'}><div className="space-y-4">
        <div><p className="text-4xl font-extrabold">{amount} ETB</p><p className="text-lg">{t('pay.' + payment.method)}, {payment.time}</p>
            <p className="text-muted">{payment.items}. {t('sell.sold_by', { name: payment.seller })} · {payment.number}</p>
            <span className={'mt-2 inline-block rounded-full px-3 py-1 font-bold ' + chip(payment)[1]}>{t(chip(payment)[0])}</span></div>
        {photo ? <img src={photo + '?at=' + payment.id} alt={t('pay.photo_of_payment')} data-payment-photo className="max-h-[60dvh] w-full rounded-2xl bg-ink object-contain" />
            : <Card><p className="font-bold">{t('pay.no_photo')}</p></Card>}
        {!photo && ['unchecked', 'problem'].includes(payment.status) && <PaymentPhoto photo={null} onPick={add} />}
        {failed && <p role="alert" className="font-bold text-red-800">{t('pay.photo_not_saved')}</p>}
        {!canAnswer && <p role="status" className="rounded-2xl bg-amber-100 p-3 font-bold">{t('pay.own_sale')}</p>}
        {canAnswer && payment.status === 'unchecked' && <div className="space-y-2">
            <p className="text-lg font-bold">{t(payment.method === 'bank' ? 'pay.look_bank' : 'pay.look_telebirr')}</p>
            <ActionForm path={path + '/check'} fixed={{ answer: 'arrived' }} label="pay.yes_arrived" className="border-0! p-0! [&>button]:min-h-15 [&>button]:w-full [&>button]:text-xl" />
            <ActionForm path={path + '/check'} fixed={{ answer: 'problem' }} label="pay.no_problem" className="border-0! p-0! [&>button]:w-full [&>button]:bg-red-800" />
        </div>}
        {canAnswer && payment.status === 'problem' && <div className="space-y-3">
            {payment.phone && <><p className="text-lg font-bold">{t('pay.first_call')}</p><a className={quietClass + ' w-full'} href={'tel:' + payment.phone}>{t('pay.call', { phone: payment.phone })}</a></>}
            <p className="text-lg font-bold">{t('pay.what_happened')}</p>
            {outcomes.map(name => <button key={name} type="button" data-outcome={name} aria-pressed={outcome === name} className={choice(outcome === name)} onClick={() => setOutcome(name)}>{t('pay.ends_' + name)}</button>)}
            {outcome === 'paid' && <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">{['cash', 'telebirr', 'bank'].map(name => <button key={name} type="button" data-method={name} aria-pressed={method === name} onClick={() => setMethod(name)}
                    className={'h-14 rounded-2xl text-lg font-bold ' + (method === name ? 'bg-ink text-white' : 'bg-soft')}>{t('pay.' + name)}</button>)}</div>
                {method === 'cash' && boxes.length > 1 && <label className="block font-medium">{t('retail.till')}<select className={inputClass} value={box} onChange={event => setBox(Number(event.target.value))}>{boxes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
                {method === 'cash' && !boxes.length && <p role="alert" className="font-bold text-red-800">{t('retail.open_box_first')}</p>}
            </div>}
            {outcome === 'returned' && <label className="flex min-h-12 items-center gap-3 text-lg"><input type="checkbox" className="size-6" checked={damaged} onChange={event => setDamaged(event.target.checked)} />{t('pay.damaged')}</label>}
            {outcome && <><p className="rounded-2xl bg-amber-100 p-3">{t('pay.then_' + outcome, { amount })}</p>
                <ActionForm key={outcome} path={path + '/resolve'} fixed={fixed} label="pay.done" className="border-0! p-0! [&>button]:min-h-15 [&>button]:w-full [&>button]:text-xl" /></>}
        </div>}
        {canUndo && !undoing && <button type="button" data-undo className={quietClass + ' w-full'} onClick={() => setUndoing(true)}>{t('pay.undo')}</button>}
        {canUndo && undoing && <div className="space-y-2 rounded-2xl bg-amber-100 p-3"><p className="font-bold">{t('pay.undo_explain')}</p>
            <ActionForm path={path + '/undo'} label="pay.undo_yes" after={() => { setUndoing(false); router.reload(); }} className="border-0! p-0! [&>button]:min-h-15 [&>button]:w-full" />
            <button type="button" className={quietClass + ' w-full bg-white'} onClick={() => setUndoing(false)}>{t('catalogui.cancel')}</button></div>}
        {givenBack > 0 && <p role="status" data-undo-refused className="rounded-2xl bg-soft p-3">{t('pay.undo_given_back')} ({money(givenBack)} ETB)</p>}
        {history.length > 0 && <Card><h2 className="font-extrabold">{t('pay.history')}</h2><ol data-history className="divide-y divide-line">{history.map((entry, index) => <li key={index} className="py-2">
            <p className="font-bold">{t('pay.event_' + entry.event)}</p><p className="text-muted">{entry.by} · <span className="whitespace-nowrap">{entry.time}</span></p></li>)}</ol></Card>}
        <Link className={quietClass + ' w-full'} href="/shop/payments">{t('pay.check_title')}</Link>
    </div></AccountLayout>;
}
