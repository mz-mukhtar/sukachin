import { group } from '../format';
import { useTranslation } from '../hooks/useTranslation';
import PaymentPhoto from './PaymentPhoto';
import { iconClass, inputClass, sellClass } from './ui';

/** Whole cents from a typed amount, or null when it is not a money amount. */
const cents = text => {
    // Commas are accepted, because the screen shows large amounts with them.
    const match = /^\s*(\d+)(?:\.(\d{0,2}))?\s*$/.exec(text.replace(/,/g, ''));

    return match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : null;
};
const amount = value => (value / 100).toFixed(2);

export default function SellPay({ total, count, tax, method, onMethod, photo, onPhoto, phone, onPhone, tender, onTender, pending, busy, ready, onBack, onComplete, children }) {
    const { t } = useTranslation();
    const due = cents(total || '') ?? 0;
    const paid = tender === '' ? due : cents(tender);
    const up = step => Math.ceil(due / step) * step;
    // The exact sum, then the next round amounts a customer is likely to hand over.
    const amounts = [...new Set([due, up(5000), up(10000), up(50000), up(100000), up(100000) + 100000])].slice(0, 4);
    const cash = method === 'cash';
    const short = cash && (paid === null || paid < due);

    return <section className="flex flex-col gap-4 bg-white p-4 lg:rounded-2xl">
        <div className="flex items-center gap-1"><button type="button" className={iconClass} aria-label={t('sell.back')} disabled={busy || pending} onClick={onBack}><span aria-hidden="true" className="text-3xl">‹</span></button>
            <h1 className="text-2xl font-extrabold">{t('sell.pay')}</h1></div>
        <div><p className="text-muted">{t('sell.customer_pays')}{!!count && ', ' + t(count === 1 ? 'sell.count_one' : 'sell.count_many', { n: count })}</p><strong data-due className="block text-5xl font-extrabold tracking-tight">{group(total)} ETB</strong>
            {tax && Number(tax) > 0 && <p className="text-muted">{t('retail.tax')} · {group(tax)} ETB</p>}</div>
        <div role="group" aria-label={t('sell.paid_with')} className="grid grid-cols-3 gap-2">{['cash', 'telebirr', 'bank'].map(name => <button key={name} type="button" data-method={name} aria-pressed={method === name} disabled={busy || pending}
            onClick={() => onMethod(name)} className={'h-16 rounded-2xl text-lg font-bold ' + (method === name ? 'bg-ink text-white' : 'bg-soft text-ink')}>{t('pay.' + name)}</button>)}</div>
        {!cash && <div className="space-y-3">
            <PaymentPhoto photo={photo} onPick={onPhoto} disabled={busy || pending} />
            <label className="block font-medium">{t('pay.customer_phone')}<input className={inputClass + ' mt-1'} name="phone" type="tel" maxLength={20} autoComplete="off" disabled={busy || pending} value={phone} onChange={event => onPhone(event.target.value)} /></label>
        </div>}
        {cash && <fieldset disabled={busy || pending} className="space-y-3">
            <legend className="mb-2 text-lg font-bold">{t('sell.cash_from')}</legend>
            <div className="grid grid-cols-2 gap-2">{amounts.map((value, index) => <button key={value} type="button" aria-pressed={paid === value} onClick={() => onTender(index ? amount(value) : '')}
                className={'h-15 rounded-2xl text-xl font-bold ' + (paid === value ? 'bg-ink text-white' : 'bg-soft text-ink')}>{index ? group(amount(value)).replace(/\.00$/, '') : t('sell.exact')}</button>)}</div>
            <label className="block font-medium">{t('sell.other_amount')}<input className={inputClass + ' mt-1'} name="tender" id="cash-tender" inputMode="decimal" autoComplete="off" value={tender} onChange={event => onTender(event.target.value)} /></label>
        </fieldset>}
        {cash && (short ? <p role="alert" className="rounded-2xl bg-red-50 p-4 font-bold text-red-800">{t('retail.tender_short')}</p>
            : <div className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-2xl bg-amber-100 px-4 py-3"><span className="text-lg font-semibold">{t('sell.change')}</span><strong data-change className="text-3xl font-extrabold whitespace-nowrap">{group(amount(paid - due))} ETB</strong></div>)}
        {children}
        <button type="button" data-complete disabled={busy || (!pending && (!ready || short))} className={sellClass + ' w-full'} onClick={onComplete}>{t(pending ? 'retail.retry' : cash ? 'retail.complete' : photo ? 'pay.save_sale' : 'pay.save_without_photo')}</button>
    </section>;
}

export function SellDone({ sale, onNew, onPhoto }) {
    const { t } = useTranslation();
    const method = sale.method || 'cash';
    const missing = method !== 'cash' && sale.photo !== 'saved';
    const changed = Number(sale.change) > 0;

    return <section data-done className="flex min-h-[calc(100dvh-4.25rem)] flex-col bg-brand p-5 pt-10 text-white lg:min-h-0 lg:rounded-2xl">
        <span aria-hidden="true" className="grid size-18 place-items-center rounded-full bg-sun text-4xl font-extrabold text-ink">✓</span>
        <h1 className="mt-4 text-2xl font-bold">{t(changed ? 'sell.change' : 'sell.done')}</h1>
        <strong className="text-6xl font-extrabold tracking-tight wrap-anywhere">{group(changed ? sale.change : sale.total)} ETB</strong>
        {sale.replay && <p role="status" className="mt-4 rounded-2xl bg-amber-100 p-3 font-bold text-ink">{t('retail.replayed')}</p>}
        <dl className="mt-6 divide-y divide-white/30 border-y border-white/30 text-lg">
            {[['sell.total', group(sale.total) + ' ETB'], ['sell.paid_with', t('pay.' + method)], ...(method === 'cash' ? [] : [['pay.photo', t(missing ? 'pay.no_photo' : 'pay.saved')]]), ['sell.receipt_no', sale.number]].map(([label, value]) =>
                <div key={label} className="flex justify-between gap-3 py-3"><dt>{t(label)}</dt><dd className="font-bold wrap-anywhere">{value}</dd></div>)}
        </dl>
        {missing && <div className="mt-4 space-y-2 text-ink">
            {sale.photo === 'failed' && <p role="alert" className="rounded-2xl bg-amber-100 p-3 font-bold">{t('pay.photo_not_saved')}</p>}
            <PaymentPhoto photo={null} onPick={onPhoto} />
        </div>}
        <div className="mt-auto grid gap-2 pt-6">
            <a data-receipt href={sale.receipt} className="grid h-14 place-items-center rounded-2xl bg-brand-dark text-lg font-bold">{t('sell.receipt')}</a>
            <button type="button" data-new-sale onClick={onNew} className="h-16 rounded-2xl bg-white text-xl font-extrabold text-ink">{t('sell.new_sale')}</button>
        </div>
    </section>;
}
