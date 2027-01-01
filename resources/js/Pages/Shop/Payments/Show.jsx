import { shown } from '../../../dates';
import { router } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import BoxChoice from '../../../Components/BoxChoice';
import PaymentPhoto from '../../../Components/PaymentPhoto';
import { ActionForm, money, uploadPhoto } from '../../../Components/Retail';
import { Badge, Card, choice, Icon, Notice, Panel, quietClass } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';
import { chip } from './Index';

export default function Show({ payment, canAnswer, isOwner, photo, boxes, history, canUndo, canAddPhoto, givenBack }) {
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

    const bare = 'border-0! p-0! bg-transparent! [&>button]:min-h-14 [&>button]:w-full [&>button]:text-lg';

    return <AccountLayout title={payment.status === 'problem' ? 'pay.did_not_arrive' : 'pay.photo'} back="/shop/payments" wide><div className="mx-auto flex max-w-5xl flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="space-y-3 max-lg:contents">
            <div className="max-lg:order-2">{photo ? <a href={photo + '?at=' + payment.id} target="_blank" rel="noreferrer"><img src={photo + '?at=' + payment.id} alt={t('pay.photo_of_payment')} data-payment-photo className="max-h-56 w-full rounded-panel bg-ink object-contain lg:max-h-[75dvh]" /><span className="mt-1.5 block text-center text-sm text-muted lg:hidden">{t('pay.tap_photo')}</span></a>
                : <div className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-panel bg-soft text-muted lg:min-h-80"><Icon name="camera" size={34} /><p className="font-medium">{t('pay.no_photo')}</p></div>}</div>
        </div>
        <div className="space-y-4 max-lg:contents">
            <Card className="max-lg:order-1"><div className="flex flex-wrap items-start justify-between gap-3"><p className="num text-5xl leading-none">{amount} <span className="etb">ETB</span></p><Badge tone={chip(payment)[1]} className="px-3! py-1! text-[0.9375rem]!">{t(chip(payment)[0])}</Badge></div>
                <p className="mt-2 text-lg">{t('pay.' + payment.method)}, {shown(payment.time)}</p>
                <p className="text-muted">{payment.items}. {t('sell.sold_by', { name: payment.seller })}, {payment.number}</p></Card>
            {/* On a phone the two answers stay above the tabs while the photo is looked at. */}
            {canAnswer && payment.status === 'unchecked' && <div data-answer className="grid grid-cols-2 gap-2 max-lg:sticky max-lg:bottom-(--tabs) max-lg:z-10 max-lg:order-3 max-lg:-mx-4 max-lg:border-t max-lg:border-line max-lg:bg-white max-lg:px-4 max-lg:py-3 lg:grid-cols-1 lg:gap-2.5">
                <p className="col-span-full font-semibold lg:text-lg">{t(payment.method === 'bank' ? 'pay.look_bank' : 'pay.look_telebirr')}</p>
                <ActionForm path={path + '/check'} fixed={{ answer: 'arrived' }} label="pay.yes_arrived" className={bare} />
                <ActionForm path={path + '/check'} fixed={{ answer: 'problem' }} label="pay.no_problem" className={bare + ' [&>button]:bg-white [&>button]:text-berbere [&>button]:ring-1 [&>button]:ring-line [&>button]:ring-inset [&>button]:hover:bg-berbere-soft'} />
            </div>}
            <div className="space-y-4 max-lg:order-4 empty:hidden">
                {canAddPhoto && !photo && ['unchecked', 'problem'].includes(payment.status) && <PaymentPhoto photo={null} onPick={add} />}
                {failed && <Notice as="p" tone="bad" role="alert" className="font-semibold">{t('pay.photo_not_saved')}</Notice>}
                {!canAnswer && <Notice as="p" role="status" className="font-semibold">{t('pay.own_sale')}</Notice>}
                {canAnswer && payment.status === 'problem' && <div className="space-y-3">
                    {payment.phone && <><p className="text-lg font-semibold">{t('pay.first_call')}</p><a className={quietClass + ' min-h-13 w-full'} href={'tel:' + payment.phone}><Icon name="phone" size={20} />{t('pay.call', { phone: payment.phone })}</a></>}
                    <p className="pt-1 text-lg font-semibold">{t('pay.what_happened')}</p>
                    <div className="grid gap-2">{outcomes.map(name => <button key={name} type="button" data-outcome={name} aria-pressed={outcome === name} className={choice(outcome === name) + ' min-h-14 rounded-tile px-4 py-2 text-left font-semibold'} onClick={() => setOutcome(name)}>{t('pay.ends_' + name)}</button>)}</div>
                    {outcome === 'paid' && <div className="space-y-3">
                        <div className="grid grid-cols-3 gap-2">{['cash', 'telebirr', 'bank'].map(name => <button key={name} type="button" data-method={name} aria-pressed={method === name} onClick={() => setMethod(name)}
                            className={choice(method === name) + ' min-h-13 rounded-tile font-semibold'}>{t('pay.' + name)}</button>)}</div>
                        {method === 'cash' && <BoxChoice boxes={boxes} value={box} onChange={setBox} />}
                    </div>}
                    {outcome === 'returned' && <label className="flex min-h-12 items-center gap-3 text-lg"><input type="checkbox" checked={damaged} onChange={event => setDamaged(event.target.checked)} />{t('pay.damaged')}</label>}
                    {outcome && <><Notice as="p">{t('pay.then_' + outcome, { amount })}</Notice>
                        <ActionForm key={outcome} path={path + '/resolve'} fixed={fixed} label="pay.done" className={bare} /></>}
                </div>}
                {canUndo && !undoing && <button type="button" data-undo className={quietClass + ' w-full'} onClick={() => setUndoing(true)}><Icon name="undo" size={19} />{t('pay.undo')}</button>}
                {canUndo && undoing && <div className="space-y-3 rounded-panel bg-sun-soft p-4"><p className="font-semibold">{t('pay.undo_explain')}</p>
                    <ActionForm path={path + '/undo'} label="pay.undo_yes" after={() => { setUndoing(false); router.reload(); }} className={bare} />
                    <button type="button" className={quietClass + ' w-full'} onClick={() => setUndoing(false)}>{t('catalogui.cancel')}</button></div>}
                {givenBack > 0 && <Notice as="p" tone="info" role="status" data-undo-refused>{t('pay.undo_given_back')} ({money(givenBack)} ETB)</Notice>}
                {history.length > 0 && <Panel title={t('pay.history')}><ol data-history className="divide-y divide-line">{history.map((entry, index) => <li key={index} className="py-2.5">
                    <p className="font-semibold">{t('pay.event_' + entry.event)}</p><p className="text-sm text-muted">{entry.by}, <span className="whitespace-nowrap">{shown(entry.time)}</span></p></li>)}</ol></Panel>}
            </div>
        </div>
    </div></AccountLayout>;
}
