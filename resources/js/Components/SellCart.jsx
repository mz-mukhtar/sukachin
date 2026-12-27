import { group, unitName } from '../format';
import { useTranslation } from '../hooks/useTranslation';
import ReceiptLookup from './ReceiptLookup';
import { Field, money } from './Retail';
import { Photo } from './SellTile';
import { iconClass, inputClass, quietClass, sellClass } from './ui';

const step = 'grid size-11 place-items-center rounded-xl bg-white text-2xl font-semibold';

/** The "This sale" view: every line with its quantity, the owner's price change and the optional customer. */
export default function SellCart({ products, cart, quote, flags, canOverride, canCustomers, onBack, onSell, ready, children }) {
    const { t } = useTranslation();
    const { draft, setDraft, step: change, update, clear } = cart;

    return <section className="space-y-3 bg-white p-4 lg:rounded-2xl">
        <div className="flex items-center gap-1">
            <button type="button" className={iconClass} aria-label={t('sell.back')} onClick={onBack}><span aria-hidden="true" className="text-3xl">‹</span></button>
            <h1 className="flex-1 text-2xl font-extrabold">{t('sell.this_sale')}</h1>
            <button type="button" className="min-h-11 px-3 text-base font-semibold text-red-800" onClick={() => { clear(); onBack(); }}>{t('sell.clear')}</button>
        </div>
        <ul className="divide-y divide-line">{draft.rows.map(row => {
            const product = products.get(row.id) || row;
            const amount = row.unit === 'kg' ? 0.5 : 1;

            return <li key={row.id} data-line={row.id} className="space-y-2 py-3">
                <div className="flex items-center gap-3">
                    <Photo product={product} className="size-12 rounded-xl" />
                    <div className="min-w-0 flex-1"><h2 className="text-[17px] font-semibold wrap-anywhere">{row.name}</h2>
                        <p className="text-base font-bold">{money(product.selling_price_minor)} ETB / {unitName(t, row.unit)}</p></div>
                </div>
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 rounded-2xl bg-soft p-1">
                        <button type="button" className={step} aria-label={t('sell.take', { name: row.name })} onClick={() => change(row, -amount)}>−</button>
                        <input className="h-11 w-20 bg-transparent text-center text-lg font-extrabold" inputMode="decimal" aria-label={t('sell.quantity', { name: row.name })} value={row.quantity} onChange={event => update(row.id, { quantity: event.target.value })} />
                        <button type="button" className={step} aria-label={t('sell.add', { name: row.name })} onClick={() => change(row, amount)}>+</button>
                    </div>
                    <span className="text-base text-muted">{unitName(t, row.unit)}</span>
                </div>
                {flags[row.id] && <p role="alert" className="rounded-xl bg-red-50 p-2 text-base font-bold text-red-800">{flags[row.id]}</p>}
                {canOverride && <details open={row.override ? true : undefined}><summary className="min-h-11 cursor-pointer py-2 font-semibold text-brand">{t('sell.change_price')}</summary>
                    <Field label="catalogui.selling_price" inputMode="decimal" value={row.override || ''} onChange={event => update(row.id, { override: event.target.value })} />
                    <Field label="retail.reason" value={row.reason || ''} onChange={event => update(row.id, { reason: event.target.value })} />
                </details>}
            </li>;
        })}</ul>
        <button type="button" className={quietClass + ' w-full'} onClick={onBack}>+ {t('sell.add_another')}</button>
        {canCustomers && <details><summary className="min-h-11 cursor-pointer py-3 font-semibold">{t('retail.customer_optional')} · {draft.customer?.name || t('retail.guest')}</summary>
            <ReceiptLookup endpoint={location.origin + '/shop/customers/lookup'} name="customer_id" label="retail.customer" selected={draft.customer} value={draft.customer?.id || ''} onSelect={customer => setDraft(previous => ({ ...previous, customer }))} />
        </details>}
        {children}
        <div data-cart-total className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] space-y-2 border-t border-line bg-white py-3 lg:bottom-0">
        <div className="flex items-baseline justify-between"><span className="text-lg font-semibold">{t('sell.total')}</span>
            <strong className={'text-3xl font-extrabold ' + (quote.updating ? 'text-muted' : '')}>{quote.total ? group(quote.total) : '—'} ETB</strong></div>
        {quote.updating && <p role="status" className="text-right text-muted">{t('sell.updating')}</p>}
        <button type="button" data-sell className={sellClass + ' w-full'} disabled={!ready} onClick={onSell}>{t('sell.button')}</button>
        </div>
    </section>;
}
