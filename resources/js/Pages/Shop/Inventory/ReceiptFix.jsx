import { Link, useForm } from '@inertiajs/react';
import { useRef } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { dialogClass } from '../../../Components/Catalog';
import { Field } from '../../../Components/Retail';
import { InventoryErrors } from '../../../Components/Inventory';
import { bigClass, buttonClass, Card, dangerClass, Notice, quietClass } from '../../../Components/ui';
import { day } from '../../../dates';
import { group, unitName } from '../../../format';
import { useTranslation } from '../../../hooks/useTranslation';
import { trimQuantity } from '../../../quantity';

/** One screen to put a delivery right: what was typed wrong, or only the price once some of it has gone. */
export default function ReceiptFix({ receipt, untouched, lines, transport, action, backUrl, stockUrl, operationKey }) {
    const { t } = useTranslation();
    const dialog = useRef(null);
    const form = useForm({ lines: lines.map(({ item, quantity, unit_cost }) => ({ item, quantity: trimQuantity(quantity), unit_cost })), transport: Number(transport) ? transport : '' });
    const set = (index, name, value) => form.setData('lines', form.data.lines.map((line, i) => i === index ? { ...line, [name]: value } : line));
    const count = (value, unit) => `${group(trimQuantity(value))} ${unitName(t, unit)}`;

    function post(mode) {
        form.transform(data => ({ operation_key: operationKey, mode, ...(mode === 'remove' ? {} : { lines: data.lines, transport: data.transport }) }));
        form.post(action, { preserveScroll: true, onFinish: () => dialog.current?.close() });
    }

    return <AccountLayout title="inventory.fix_delivery" back={backUrl}>
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); post(untouched ? 'replace' : 'price'); }}>
            <p className="text-lg text-muted">#{receipt.id}{receipt.supplier && `, ${receipt.supplier}`}, {day(String(receipt.received_date).slice(0, 10))}</p>
            <Notice as="p" tone="info">{t(untouched ? 'inventory.fix_untouched' : 'inventory.fix_used')}{!untouched && <> <Link className="font-bold underline" href={stockUrl}>{t('owner.check_stock')}</Link></>}</Notice>
            <InventoryErrors errors={form.errors} />
            {lines.map((line, index) => <Card key={line.item} className="space-y-3">
                <div><h2 className="text-xl font-bold break-words">{line.product}</h2>
                    {!untouched && <p className="mt-1 text-muted">{t('inventory.fix_gone_left', { gone: count(line.gone, line.unit), left: count(line.left, line.unit) })}</p>}</div>
                <div className="grid gap-3 sm:grid-cols-2">
                    {untouched && <Field label="inventory.fix_how_many" name={`quantity-${line.item}`} required inputMode="decimal" autoComplete="off" value={form.data.lines[index].quantity} onChange={e => set(index, 'quantity', e.target.value)} />}
                    <Field label="inventory.fix_price_each" name={`unit_cost-${line.item}`} required inputMode="decimal" autoComplete="off" value={form.data.lines[index].unit_cost} onChange={e => set(index, 'unit_cost', e.target.value)} />
                </div>
            </Card>)}
            {untouched && form.data.transport !== '' && <Card><Field label="inventory.transport" name="transport" inputMode="decimal" autoComplete="off" value={form.data.transport} onChange={e => form.setData('transport', e.target.value)} /></Card>}
            {!untouched && <p className="text-muted">{t('inventory.fix_price_effect')}</p>}
            <button className={buttonClass + bigClass} disabled={form.processing || !form.isDirty}>{t(form.processing ? 'authui.working' : 'inventory.fix_save')}</button>
            <Link className={quietClass + ' w-full'} href={backUrl}>{t('catalogui.cancel')}</Link>
        </form>
        {untouched && <div className="mt-8 border-t border-line pt-5"><p className="mb-2 text-muted">{t('inventory.fix_remove_help')}</p>
            <button type="button" data-remove-delivery className={dangerClass} onClick={() => dialog.current.showModal()}>{t('inventory.fix_remove')}</button></div>}
        <dialog ref={dialog} aria-labelledby="remove-title" className={dialogClass}><h2 id="remove-title" className="text-2xl font-bold">{t('inventory.fix_remove')}</h2><p className="my-4 text-muted">{t('inventory.fix_remove_confirm')}</p>
            <div className="flex flex-wrap gap-2.5"><button type="button" data-confirm-remove disabled={form.processing} className={dangerClass} onClick={() => post('remove')}>{t('catalogui.confirm')}</button><button type="button" disabled={form.processing} className={quietClass} onClick={() => dialog.current.close()}>{t('catalogui.cancel')}</button></div></dialog>
    </AccountLayout>;
}
