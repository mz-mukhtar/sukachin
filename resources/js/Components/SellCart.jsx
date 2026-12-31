import { group, unitName } from '../format';
import { useTranslation } from '../hooks/useTranslation';
import ReceiptLookup from './ReceiptLookup';
import { Field, money } from './Retail';
import { Photo } from './SellTile';
import Stepper from './Stepper';
import { Etb, Icon, iconClass, More, Notice, quietClass, sellClass } from './ui';

/**
 * The "This sale" view: every line with its quantity, the owner's price change and the optional customer.
 * `docked` is the ticket beside the products on a computer, which is always there and has no way back.
 */
export default function SellCart({ products, cart, quote, flags, canOverride, canCustomers, onBack, onSell, ready, docked = false, children }) {
    const { t } = useTranslation();
    const { draft, setDraft, step: change, update, clear } = cart;
    const empty = !draft.rows.length;

    return <section data-ticket className={docked ? 'flex h-full flex-col bg-white' : 'mx-auto flex min-h-dvh max-w-2xl flex-col bg-white'}>
        <div className={'flex items-center gap-1 border-b border-line bg-white px-2 ' + (docked ? 'min-h-16 pl-5' : 'sticky top-0 z-10 min-h-16')}>
            {!docked && <button type="button" className={iconClass} aria-label={t('sell.back')} onClick={onBack}><Icon name="back" size={26} /></button>}
            <h1 className="flex-1 text-2xl font-bold">{t('sell.this_sale')}</h1>
            {!empty && <button type="button" className="min-h-11 rounded-control px-3 font-semibold text-berbere hover:bg-berbere-soft" onClick={() => { clear(); onBack?.(); }}>{t('sell.clear')}</button>}
        </div>
        {docked && empty && <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center text-muted"><span className="grid size-16 place-items-center rounded-full bg-page"><Icon name="sell" size={30} /></span><p className="max-w-52">{t('sell.tap_to_start')}</p></div>}
        {!empty && <div className={docked ? 'min-h-0 flex-1 overflow-y-auto px-5' : 'flex-1 px-4'}>
            <ul className="divide-y divide-line">{draft.rows.map(row => {
                const product = products.get(row.id) || row;
                const amount = row.unit === 'kg' ? 0.5 : 1;

                // The stepper sits at the end of the "Change price" line; opening that line pushes only what is under it.
                return <li key={row.id} data-line={row.id} className="relative py-3.5">
                    <div className="flex items-center gap-3">
                        <Photo product={product} className="size-12 rounded-tile" />
                        <h2 className="min-w-0 flex-1 text-base leading-snug font-semibold tracking-normal wrap-anywhere">{row.name}</h2>
                        <p className="num shrink-0 text-right text-xl leading-tight">{money(product.selling_price_minor)} <span className="etb">ETB<span className="block font-medium text-muted"> / {unitName(t, row.unit)}</span></span></p>
                    </div>
                    <div className="relative mt-1.5 min-h-13">
                        <Stepper className="absolute top-0 right-0 z-1" less={t('sell.take', { name: row.name })} more={t('sell.add', { name: row.name })} onLess={() => change(row, -amount)} onMore={() => change(row, amount)}>
                            <input className="num h-11 w-14 rounded-control bg-transparent text-center text-xl focus:bg-white focus:outline-2 focus:outline-brand" inputMode="decimal" aria-label={t('sell.quantity', { name: row.name })} value={row.quantity} onChange={event => update(row.id, { quantity: event.target.value })} /></Stepper>
                        {canOverride && <details open={row.override ? true : undefined}><summary className="inline-flex min-h-13 items-center gap-2 pr-3 text-[0.9375rem] font-semibold text-brand"><Icon name="edit" size={17} />{t('sell.change_price')}</summary>
                            <div className="grid grid-cols-2 gap-3 pt-2 pb-1">
                                <Field label="catalogui.selling_price" inputMode="decimal" value={row.override || ''} onChange={event => update(row.id, { override: event.target.value })} />
                                <Field label="retail.reason" value={row.reason || ''} onChange={event => update(row.id, { reason: event.target.value })} />
                            </div></details>}
                    </div>
                    {flags[row.id] && <Notice as="p" tone="bad" role="alert" className="mt-2 font-semibold">{flags[row.id]}</Notice>}
                </li>;
            })}</ul>
            {!docked && <button type="button" className={quietClass + ' mb-3 w-full'} onClick={onBack}><Icon name="plus" size={19} />{t('sell.add_another')}</button>}
            {canCustomers && <More bare className="border-t border-line" title={<span className="flex items-center gap-2.5"><Icon name="person" size={19} className="text-muted" />{draft.customer?.name || t('retail.customer_optional')}</span>}>
                <ReceiptLookup endpoint={location.origin + '/shop/customers/lookup'} name="customer_id" label="retail.customer" selected={draft.customer} value={draft.customer?.id || ''} onSelect={customer => setDraft(previous => ({ ...previous, customer }))} />
            </More>}
            <div className="space-y-3 pb-3 empty:hidden">{children}</div>
        </div>}
        {!empty && <div data-cart-total className={'space-y-3 border-t border-line bg-white ' + (docked ? 'p-5' : 'sticky bottom-(--tabs) z-10 px-4 pt-3 pb-4')}>
            <div className="flex items-baseline justify-between gap-3"><span className="text-lg font-medium">{t('sell.total')}</span>
                <strong className={'num text-4xl leading-none ' + (quote.updating ? 'text-muted' : '')}>{quote.total ? group(quote.total) : '—'} <span className="etb">ETB</span></strong></div>
            {quote.updating && <p role="status" className="text-right text-[0.9375rem] text-muted">{t('sell.updating')}</p>}
            <button type="button" data-sell className={sellClass + ' w-full'} disabled={!ready} onClick={onSell}>{t('sell.button')}<Icon name="next" size={20} weight={2.6} /></button>
        </div>}
    </section>;
}
