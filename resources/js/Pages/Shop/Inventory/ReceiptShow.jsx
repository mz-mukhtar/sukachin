import { trimQuantity } from '../../../quantity';
import { day } from '../../../dates';
import { group, unitName } from '../../../format';
import { Link, useForm } from '@inertiajs/react';
import { useRef } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { buttonClass, dialogClass, quietClass } from '../../../Components/Catalog';
import { Badge, bigClass, Card, dangerClass, Icon, List, Notice } from '../../../Components/ui';
import { InventoryErrors, InventoryTable, statusTone } from '../../../Components/Inventory';
import { useTranslation } from '../../../hooks/useTranslation';

/** Costs are kept to four places; the last two are shown only when they say something. */
const cost = value => group(String(value).replace(/(\.\d\d)00$/, '$1'));

export default function ReceiptShow({ receipt, fixed, fixUrl, postUrl, cancelUrl, editUrl, invalidSelection, stockUrl, operationKey }) {
    const { t } = useTranslation();
    const dialog = useRef(null);
    const form = useForm({ operation_key: operationKey, lock_version: receipt.lock_version, confirmed: true });
    // Where everything is for sale, saying so on every line tells nobody anything.
    const aside = receipt.lines.some(line => line.stock_status !== 'saleable');
    const status = ['replaced', 'removed'].includes(fixed?.kind) ? fixed.kind : receipt.status;
    const send = url => { form.transform(() => ({ operation_key: operationKey, lock_version: receipt.lock_version, confirmed: true })); form.post(url, { onFinish: () => dialog.current?.close() }); };

    return <AccountLayout title="inventory.receipt" back="/shop/receipts" wide>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-2xl font-bold">#{receipt.id}{receipt.supplier && `, ${receipt.supplier}`}</h2><p className="mt-1 text-muted">{receipt.reference && receipt.reference + ', '}{day(String(receipt.received_date).slice(0, 10))}</p>
            {receipt.notes && <p className="mt-2 break-words whitespace-pre-wrap">{receipt.notes}</p>}</div><Badge tone={statusTone(status)} className="px-3.5! py-1! text-[0.9375rem]!">{t(`inventory.${status}`)}</Badge></div>
        {fixed && <Notice as="p" tone="info" className="mb-4">{t(`inventory.fix_note_${fixed.kind}`, { id: fixed.id })}{fixed.url && <> <Link className="font-bold underline" href={fixed.url}>{t('inventory.fix_open', { id: fixed.id })}</Link></>}</Notice>}
        {invalidSelection && <Notice as="p" role="alert" className="mb-4">{t('inventory.replace_archived')}</Notice>}
        <dl className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{['purchase', 'transport', 'labor', 'landed'].map(component => <div key={component} className={'rounded-panel p-4 ' + (component === 'landed' ? 'bg-forest text-white' : 'bg-white shadow-card')}><dt className="text-[0.9375rem] opacity-75">{t(`inventory.${component}`)}</dt><dd className="num mt-1 text-2xl leading-tight">{cost(receipt[component])} <span className="etb">ETB</span></dd></div>)}</dl>
        <Card flush className="px-4 md:hidden"><List>{receipt.lines.map((line, i) =>
            <li key={i} className="flex items-start justify-between gap-3 py-3"><span className="min-w-0"><strong className="block font-semibold break-words">{line.name}</strong><span className="text-sm text-muted">{group(trimQuantity(String(line.quantity)))} {unitName(t, line.unit)}{aside && ', ' + t(`inventory.${line.stock_status}`)}</span></span>
                <span className="text-right"><span className="block text-sm text-muted">{t('inventory.landed')}</span><span className="num text-lg">{cost(line.landed)}</span></span></li>)}</List></Card>
        <InventoryTable className="hidden md:block" headings={['catalogui.name', 'inventory.quantity', 'inventory.purchase', 'inventory.transport', 'inventory.labor', 'inventory.landed', 'inventory.unit_landed', ...(aside ? ['inventory.status'] : [])]}>
            {receipt.lines.map((line, index) => <tr key={index} className="tabular-nums"><td className="min-w-48 font-semibold">{line.name}</td><td className="whitespace-nowrap">{group(trimQuantity(String(line.quantity)))} {unitName(t, line.unit)}</td><td className="text-muted">{cost(line.purchase)}</td><td className="text-muted">{cost(line.transport)}</td><td className="text-muted">{cost(line.labor)}</td><td className="font-semibold">{cost(line.landed)}</td><td>{cost(line.unit_landed)}</td>{aside && <td><Badge tone={line.stock_status === 'saleable' ? 'good' : 'plain'}>{t(`inventory.${line.stock_status}`)}</Badge></td>}</tr>)}
        </InventoryTable>
        <p className="my-4 max-w-3xl text-[0.9375rem] text-muted">{t('inventory.unit_cost_help')}</p><InventoryErrors errors={form.errors} />
        {postUrl && <Notice as="p" tone="info" className="mb-4 font-semibold">{t('inventory.check_before')}</Notice>}
        <div className="grid gap-2.5 sm:flex sm:flex-wrap">
            {postUrl && <button type="button" data-add-to-stock disabled={form.processing} className={buttonClass + ' min-h-13 sm:px-7'} onClick={() => send(postUrl)}>{t(form.processing ? 'authui.working' : 'inventory.post')}</button>}
            {receipt.status === 'posted' && <Link href={stockUrl} className={buttonClass}>{t('owner.check_stock')}</Link>}
            {fixUrl && <Link href={fixUrl} data-fix-delivery className={quietClass}><Icon name="edit" size={18} />{t('inventory.fix_delivery')}</Link>}
            {editUrl && <Link href={editUrl} className={quietClass}><Icon name="edit" size={18} />{t('inventory.edit_draft')}</Link>}
            {cancelUrl && <button type="button" className={dangerClass} onClick={() => dialog.current.showModal()}>{t('inventory.cancel_draft')}</button>}</div>
        {cancelUrl && <dialog ref={dialog} aria-labelledby="cancel-title" className={dialogClass}><h2 id="cancel-title" className="text-2xl font-bold">{t('inventory.cancel_draft')}</h2><p className="my-4 text-muted">{t('inventory.cancel_confirm')}</p>
            <div className="flex flex-wrap gap-2.5"><button type="button" disabled={form.processing} className={dangerClass} onClick={() => send(cancelUrl)}>{t('catalogui.confirm')}</button><button type="button" disabled={form.processing} className={quietClass} onClick={() => dialog.current.close()}>{t('catalogui.cancel')}</button></div></dialog>}
    </AccountLayout>;
}
