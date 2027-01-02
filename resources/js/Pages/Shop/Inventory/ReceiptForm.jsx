import { useRef, useState } from 'react';
import ReceiptLookup from '../../../Components/ReceiptLookup';
import LastPaid from '../../../Components/LastPaid';
import { useForm, usePage } from '@inertiajs/react';
import StockShell from '../../../Components/StockShell';
import AccountLayout from '../../../Components/AccountLayout';
import { Input, inputClass, buttonClass, quietClass } from '../../../Components/Catalog';
import { bigClass, Card, Icon, More } from '../../../Components/ui';
import { InventoryErrors } from '../../../Components/Inventory';
import { useTranslation } from '../../../hooks/useTranslation';

const emptyLine = () => ({ product_id: '', unit: 'pcs', quantity: '', unit_purchase_cost: '', stock_status: 'saleable', zero_cost_acknowledged: false });
function fixedAmount(value, scale) {
    if (typeof value !== 'string' || !/^[0-9]{1,20}(?:\.[0-9]+)?$/.test(value)) return null;
    const [whole, fraction = ''] = value.split('.');
    return fraction.length > scale ? null : BigInt(whole + fraction.padEnd(scale, '0'));
}

function purchaseEstimate(lines) {
    let total = 0n;
    for (const line of lines) {
        const quantity = fixedAmount(line.quantity.startsWith('.') ? '0' + line.quantity : line.quantity, 3);
        const cost = fixedAmount(line.unit_purchase_cost, 4);
        if (!line.product_id || quantity === null || cost === null || quantity === 0n || (line.unit === 'pcs' && line.quantity.includes('.'))) return null;
        total += (quantity * cost + 500n) / 1000n;
    }
    return (total / 10000n).toString() + '.' + (total % 10000n).toString().padStart(4, '0');
}

/** 12.0000 is shown as 12.00; a part of a cent stays. */
const tidy = value => value.replace(/(\.\d\d)00$/, '$1');

export default function ReceiptForm({ products, supplier, productSearch, supplierSearch, draft, version, action, operationKey, today, links }) {
    const { t } = useTranslation();
    const element = useRef(null);
    const summary = useRef(null);
    const [selectedSupplier, setSupplier] = useState(supplier);
    const [selectedProducts, setProducts] = useState(Object.fromEntries(products.map(p => [p.id, p])));
    const form = useForm({ operation_key: operationKey, supplier_id: '', received_date: today, reference_no: '', notes: '', transport_total: '0.00', labor_total: '0.00', lines: [emptyLine()], ...(draft || {}), ...(draft ? { lock_version: version } : {}) });
    const estimatedPurchase = purchaseEstimate(form.data.lines);
    function update(index, values) { form.setData('lines', form.data.lines.map((line, i) => i === index ? { ...line, ...values } : line)); }
    function submit(event) {
        event.preventDefault();
        form[draft ? 'patch' : 'post'](action, { onError(errors) {
            if (errors.operation) return;
            requestAnimationFrame(() => {
                const field = Object.keys(errors).map(key => element.current?.elements.namedItem(key)).find(input => input && input.type !== 'hidden');
                (field || summary.current)?.focus();
            });
        } });
    }
    const count = form.data.lines.filter(line => line.product_id).length;
    // With suppliers switched off nobody is asked who brought it, and the delivery starts at what came.
    const named = usePage().props.tools?.suppliers !== false;
    const chosen = !named || Boolean(form.data.supplier_id);
    const error = key => form.errors[key];
    const box = (index, key, label, value) => { const name = `lines.${index}.${key}`, message = form.errors[name];

        return <label className="flex min-w-0 flex-col text-[0.9375rem] font-semibold"><span className="flex-1">{label}</span><input name={name} required inputMode="decimal" aria-invalid={!!message} aria-describedby={`${name}-error`} className={`${inputClass} num mt-1.5 text-xl`} value={value} onChange={event => update(index, { [key]: event.target.value })} /><span id={`${name}-error`} className="text-sm font-medium text-berbere">{message && t(message)}</span></label>; };
    const step = (number, title) => <h2 className="flex items-center gap-3 text-lg font-bold"><span aria-hidden="true" className="num grid size-8 place-items-center rounded-full bg-forest text-base text-white">{number}</span>{title}</h2>;
    const extrasOpen = ['reference_no', 'notes', 'transport_total', 'labor_total', 'received_date'].some(error) || draft?.notes || draft?.reference_no || undefined;

    // A new delivery is one of the Stock tabs. Changing a saved one is its own screen, with a way back.
    const frame = content => draft ? <AccountLayout title="inventory.edit_draft" back="/shop/inventory" wide>{content}</AccountLayout> : <StockShell links={links}>{content}</StockShell>;

    return frame(<form ref={element} onSubmit={submit}>
        <div ref={summary} tabIndex={-1}><InventoryErrors errors={form.errors} /></div>
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start xl:gap-8">
            <div className="min-w-0 space-y-4">
                {named && <Card flush className="space-y-4 p-4 sm:p-6">{step(1, t('inventory.who_from'))}
                    <ReceiptLookup required endpoint={supplierSearch} label="inventory.supplier" name="supplier_id" selected={selectedSupplier} value={form.data.supplier_id} error={form.errors.supplier_id}
                        onSelect={item => { setSupplier(item); form.setData('supplier_id', item?.id ?? ''); }} /></Card>}
                {chosen && <>
                    <Card flush className="space-y-4 p-4 sm:p-6">{step(named ? 2 : 1, t('inventory.what_came'))}
                        {form.data.lines.map((line, index) => { const wrong = key => form.errors[`lines.${index}.${key}`];
                            const total = purchaseEstimate([line]);
                            const zero = fixedAmount(line.unit_purchase_cost, 4) === 0n;

                            return <fieldset key={index} className="receipt-line min-w-0 space-y-3 rounded-tile bg-page p-3 sm:p-4"><legend className="sr-only">{t('inventory.line')} {index + 1}</legend>
                                <ReceiptLookup required endpoint={productSearch} name={`lines.${index}.product_id`} label="catalogui.products" value={line.product_id}
                                    selected={selectedProducts[line.product_id]} error={wrong('product_id')} onSelect={item => {
                                        if (item) setProducts(prev => ({ ...prev, [item.id]: item }));
                                        update(index, { product_id: item?.id ?? '', unit: item?.unit ?? 'pcs' });
                                    }} />
                                <div className={'grid grid-cols-2 gap-3 ' + (line.product_id ? '' : 'hidden')}>{box(index, 'quantity', <>{t('inventory.quantity')} ({t(`catalogui.${line.unit}`)})</>, line.quantity)}{box(index, 'unit_purchase_cost', <>{t('inventory.unit_purchase')} (ETB)</>, line.unit_purchase_cost)}</div>
                                {selectedProducts[line.product_id]?.history && <LastPaid history={selectedProducts[line.product_id].history} sells={selectedProducts[line.product_id].sells} unit={line.unit} value={line.unit_purchase_cost} onUse={price => update(index, { unit_purchase_cost: price })} />}
                                {total !== null && <p className="flex justify-between gap-3 text-[0.9375rem]"><span className="text-muted">{t('inventory.line_total')}</span><strong className="num text-lg">{tidy(total)} <span className="etb">ETB</span></strong></p>}
                                {(zero || line.zero_cost_acknowledged || wrong('zero_cost_acknowledged')) && <label className="flex items-center gap-3 text-[0.9375rem]"><input type="checkbox" name={`lines.${index}.zero_cost_acknowledged`} checked={line.zero_cost_acknowledged} onChange={event => update(index, { zero_cost_acknowledged: event.target.checked })} />{t('inventory.zero_ack')}</label>}
                                <div className="flex flex-wrap items-start justify-between gap-x-3">
                                    {/* Goods set aside can never be sold or taken out again, so the choice is only offered to a saved delivery that already has it. */}
                                    {line.product_id && (draft?.lines ?? []).some(saved => saved.stock_status === 'quarantined') ? <More bare className="min-w-0 flex-1" title={<span className="text-[0.9375rem] text-muted">{t('inventory.status')}: {t('inventory.' + line.stock_status)}</span>} open={line.stock_status === 'quarantined' || wrong('stock_status') ? true : undefined} inside="pb-2">
                                        <label className="block text-[0.9375rem] font-semibold">{t('inventory.status')}<select name={`lines.${index}.stock_status`} className={`${inputClass} mt-1.5 font-normal`} value={line.stock_status} onChange={event => update(index, { stock_status: event.target.value })}><option value="saleable">{t('inventory.saleable')}</option><option value="quarantined">{t('inventory.quarantined')}</option></select></label></More> : <span />}
                                    {form.data.lines.length > 1 && <button type="button" className="min-h-13 rounded-control px-3 font-semibold text-berbere hover:bg-berbere-soft" onClick={() => form.setData('lines', form.data.lines.filter((_, i) => i !== index))}>{t('catalogui.remove')}</button>}
                                </div>
                            </fieldset>; })}
                        <button type="button" data-add-line className={quietClass + ' w-full'} disabled={form.data.lines.length >= 100} onClick={() => form.setData('lines', [...form.data.lines, emptyLine()])}><Icon name="plus" size={19} />{t('inventory.add_line')}</button>
                    </Card>
                    <More title={<><span className="block">{t('inventory.extras')}</span><span className="block text-sm font-normal text-muted">{t('inventory.extras_help')}</span></>} open={extrasOpen} inside="grid gap-4 pb-5 sm:grid-cols-2" onInvalidCapture={event => { event.currentTarget.open = true; }}>
                        <Input name="transport_total" label="inventory.transport" form={form} required inputMode="decimal" className="num text-lg" /><Input name="labor_total" label="inventory.labor" form={form} required inputMode="decimal" className="num text-lg" />
                        <p className="text-sm text-muted sm:col-span-2">{t('inventory.allocation_help')}</p>
                        <Input name="received_date" type="date" label="inventory.received_date" form={form} required /><Input name="reference_no" label="inventory.reference" form={form} maxLength={120} />
                        <div className="sm:col-span-2"><Input name="notes" label="inventory.notes" form={form} maxLength={2000} /></div>
                    </More>
                </>}
            </div>
            {chosen && <section className={'receipt-review space-y-2.5 border-line bg-white lg:top-24 lg:sticky lg:space-y-4 lg:rounded-panel lg:p-5 lg:shadow-card ' + (count ? 'sticky bottom-(--tabs) z-10 -mx-4 border-t px-4 py-3 sm:mx-0' : 'rounded-panel p-4 shadow-card')}>
                <h2 className="sr-only">{t('inventory.review')}</h2>
                <p aria-live="polite" className="flex items-baseline justify-between gap-3 lg:flex-col lg:items-start lg:gap-1"><span className="text-muted">{t('work.purchase_estimate')}</span>
                    <strong className="num text-2xl leading-tight whitespace-nowrap lg:text-4xl">{estimatedPurchase !== null ? tidy(estimatedPurchase) : '—'} <span className="etb">ETB</span></strong></p>
                <button disabled={form.processing} className={buttonClass + bigClass}>{t(form.processing ? 'authui.working' : 'inventory.preview')}</button>
                <p className="hidden text-center text-sm text-muted lg:block">{t('inventory.draft_help')}</p>
            </section>}
        </div>
    </form>);
}
