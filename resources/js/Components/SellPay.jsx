import { group } from '../format';
import { useTranslation } from '../hooks/useTranslation';
import PaymentPhoto from './PaymentPhoto';
import { choice, Icon, iconClass, inputClass, Notice, sellClass } from './ui';

const methodIcons = { cash: 'cash', telebirr: 'mobile', bank: 'bank' };
/** Whole cents from a typed amount, or null when it is not a money amount. */
const cents = text => {
    // Commas are accepted, because the screen shows large amounts with them.
    const match = /^\s*(\d+)(?:\.(\d{0,2}))?\s*$/.exec(text.replace(/,/g, ''));

    return match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : null;
};
const amount = value => (value / 100).toFixed(2);

export default function SellPay({ total, count, tax, method, onMethod, photo, onPhoto, phone, onPhone, tender, onTender, pending, busy, ready, onBack, onComplete, docked = false, children }) {
    const { t } = useTranslation();
    const due = cents(total || '') ?? 0;
    const paid = tender === '' ? due : cents(tender);
    const up = step => Math.ceil(due / step) * step;
    // The exact sum, then the next round amounts a customer is likely to hand over.
    const amounts = [...new Set([due, up(5000), up(10000), up(50000), up(100000), up(100000) + 100000])].slice(0, 4);
    const cash = method === 'cash';
    const short = cash && (paid === null || paid < due);

    return <section className={docked ? 'flex h-full flex-col bg-white' : 'mx-auto flex min-h-dvh max-w-2xl flex-col bg-white'}>
        <div className="flex min-h-16 items-center gap-1 border-b border-line px-2"><button type="button" className={iconClass + ' disabled:opacity-40'} aria-label={t('sell.back')} disabled={busy || pending} onClick={onBack}><Icon name="back" size={26} /></button>
            <h1 className="text-2xl font-bold">{t('sell.pay')}</h1></div>
        <div className={'space-y-5 p-4 ' + (docked ? 'min-h-0 flex-1 overflow-y-auto px-5' : 'flex-1')}>
            <div><p className="text-muted">{t('sell.customer_pays')}{!!count && ', ' + t(count === 1 ? 'sell.count_one' : 'sell.count_many', { n: count })}</p><strong data-due className="num mt-1 block text-[clamp(2.6rem,14.2vw,3.75rem)] leading-none wrap-anywhere">{group(total)} <span className="etb">ETB</span></strong>
                {tax && Number(tax) > 0 && <p className="mt-2 text-muted">{t('retail.tax')} <span className="num font-medium">{group(tax)} ETB</span></p>}</div>
            <div role="group" aria-label={t('sell.paid_with')} className="grid grid-cols-3 gap-2">{['cash', 'telebirr', 'bank'].map(name => <button key={name} type="button" data-method={name} aria-pressed={method === name} disabled={busy || pending}
                onClick={() => onMethod(name)} className={choice(method === name) + ' flex min-h-18 flex-col items-center justify-center gap-1 rounded-tile px-1 font-semibold'}><Icon name={methodIcons[name]} size={24} />{t('pay.' + name)}</button>)}</div>
            {!cash && <div className="space-y-4">
                <PaymentPhoto photo={photo} onPick={onPhoto} disabled={busy || pending} />
                <label className="block text-[0.9375rem] font-semibold">{t('pay.customer_phone')}<input className={inputClass + ' mt-1.5 font-normal'} name="phone" type="tel" maxLength={20} autoComplete="off" disabled={busy || pending} value={phone} onChange={event => onPhone(event.target.value)} /></label>
            </div>}
            {cash && <fieldset disabled={busy || pending}>
                <legend className="mb-2 text-[0.9375rem] font-semibold">{t('sell.cash_from')}</legend>
                <div className="grid grid-cols-2 gap-2">{amounts.map((value, index) => <button key={value} type="button" aria-pressed={paid === value} onClick={() => onTender(index ? amount(value) : '')}
                    className={choice(paid === value) + ' min-h-14 rounded-tile text-2xl ' + (index ? 'num' : 'text-lg! font-semibold')}>{index ? group(amount(value)).replace(/\.00$/, '') : t('sell.exact')}</button>)}</div>
                <label className="mt-4 block text-[0.9375rem] font-semibold">{t('sell.other_amount')}<input className={inputClass + ' num mt-1.5 text-2xl'} name="tender" id="cash-tender" inputMode="decimal" autoComplete="off" value={tender} onChange={event => onTender(event.target.value)} /></label>
            </fieldset>}
            {children}
        </div>
        <div className={'space-y-3 border-t border-line bg-white p-4 ' + (docked ? 'px-5 pb-5' : 'sticky bottom-(--tabs)')}>
            {cash && (short ? <Notice as="p" tone="bad" role="alert" className="font-semibold">{t('retail.tender_short')}</Notice>
                : <div className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="text-lg font-medium">{t('sell.change')}</span><strong data-change className="num text-4xl leading-none">{group(amount(paid - due))} <span className="etb">ETB</span></strong></div>)}
            <button type="button" data-complete disabled={busy || (!pending && (!ready || short))} className={sellClass + ' w-full'} onClick={onComplete}>{t(pending ? 'retail.retry' : cash ? 'retail.complete' : photo ? 'pay.save_sale' : 'pay.save_without_photo')}</button>
        </div>
    </section>;
}

export function SellDone({ sale, onNew, onPhoto, docked = false }) {
    const { t } = useTranslation();
    const method = sale.method || 'cash';
    const missing = method !== 'cash' && sale.photo !== 'saved';
    const changed = Number(sale.change) > 0;

    return <section data-done className={'on-dark flex flex-col deep ' + (docked ? 'h-full overflow-y-auto' : 'min-h-dvh')}>
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col p-5 pt-7">
            <span aria-hidden="true" className="grid size-16 place-items-center rounded-full bg-sun text-ink"><Icon name="check" size={36} weight={3} /></span>
            <h1 className="mt-5 text-2xl font-semibold">{t(changed ? 'sell.change' : 'sell.done')}</h1>
            <strong className="num mt-1 block text-7xl leading-none wrap-anywhere">{group(changed ? sale.change : sale.total)} <span className="etb">ETB</span></strong>
            {sale.replay && <Notice as="p" role="status" className="mt-4 font-semibold">{t('retail.replayed')}</Notice>}
            <dl className="mt-6 divide-y divide-white/15 border-y border-white/15">
                {[['sell.total', group(sale.total) + ' ETB'], ['sell.paid_with', t('pay.' + method)], ...(method === 'cash' ? [] : [['pay.photo', t(missing ? 'pay.no_photo' : 'pay.saved')]]), ['sell.receipt_no', sale.number]].map(([label, value]) =>
                    <div key={label} className="flex justify-between gap-3 py-3"><dt className="text-white/75">{t(label)}</dt><dd className="font-semibold wrap-anywhere">{value}</dd></div>)}
            </dl>
            {missing && <div className="mt-4 space-y-3 text-ink">
                {sale.photo === 'failed' && <Notice as="p" role="alert" className="font-semibold">{t('pay.photo_not_saved')}</Notice>}
                <PaymentPhoto photo={null} onPick={onPhoto} />
            </div>}
            <div className="mt-auto grid gap-2.5 pt-7">
                <button type="button" data-new-sale onClick={onNew} className={sellClass + ' w-full'}>{t('sell.new_sale')}</button>
                <a data-receipt href={sale.receipt} className="flex min-h-13 items-center justify-center gap-2 rounded-control bg-white/12 font-semibold hover:bg-white/20"><Icon name="bill" size={20} />{t('sell.receipt')}</a>
            </div>
        </div>
    </section>;
}
