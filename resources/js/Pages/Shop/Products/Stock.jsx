import { Link, useForm } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { Input } from '../../../Components/Catalog';
import { buttonClass, quietClass, inputClass } from '../../../Components/ui';
import { group, unitName } from '../../../format';
import { useTranslation } from '../../../hooks/useTranslation';
import stepQuantity from '../../../quantity';

const number = text => /^\d+(\.\d{1,4})?$/.test(String(text).trim()) ? Number(text) : null;
const plain = value => String(Math.round(value * 1000) / 1000);

/** New stock without a supplier form: how many, what each cost, and optionally transport and who it came from. */
export default function Stock({ product, current, suppliers, action, backUrl, fullFormUrl }) {
    const { t } = useTranslation();
    const [key] = useState(() => crypto.randomUUID());
    const form = useForm({ operation_key: key, quantity: '', unit_cost: '', transport: '', supplier_name: '' });
    const came = number(form.data.quantity), each = number(form.data.unit_cost), transport = number(form.data.transport) ?? 0;
    const total = came > 0 && each !== null ? came * each + transport : null;
    function submit(event) {
        event.preventDefault();
        if (!form.processing) form.post(action);
    }

    return <AccountLayout title="catalogui.new_stock">
        <form noValidate onSubmit={submit} className="space-y-4">
            <div className="flex items-center gap-3">
                {product.image_url && <img src={product.image_url} alt="" className="size-16 shrink-0 rounded-xl object-cover" />}
                <p className="min-w-0 wrap-anywhere"><span className="block text-xl font-extrabold">{product.name}</span>
                    <span className="block text-muted">{t('sell.in_stock', { n: current })} · {unitName(t, product.unit)}</span></p>
            </div>
            <div><label htmlFor="quantity" className="block text-lg font-bold">{t('catalogui.how_many_came')}</label>
                <div className="mt-2 flex items-center gap-2">
                    <button type="button" aria-label={t('retail.one_less')} className={quietClass + ' size-14 text-2xl'} onClick={() => form.setData('quantity', stepQuantity(form.data.quantity || '0', -1))}>−</button>
                    <input id="quantity" name="quantity" inputMode="decimal" autoComplete="off" aria-invalid={!!form.errors.quantity} className={inputClass + ' h-14 text-center text-3xl font-extrabold'} value={form.data.quantity} onChange={event => form.setData('quantity', event.target.value)} />
                    <button type="button" aria-label={t('retail.one_more')} className={quietClass + ' size-14 text-2xl'} onClick={() => form.setData('quantity', stepQuantity(form.data.quantity || '0', 1))}>+</button>
                </div>
                {form.errors.quantity && <p role="alert" className="mt-1 text-sm text-red-800">{t(form.errors.quantity)}</p>}
            </div>
            <div className="grid grid-cols-2 items-end gap-3">
                <Input name="unit_cost" label="retail.paid_each" form={form} inputMode="decimal" autoComplete="off" />
                <Input name="transport" label="catalogui.transport_if_any" form={form} inputMode="decimal" autoComplete="off" />
            </div>
            <Input name="supplier_name" label="catalogui.bought_from" form={form} maxLength={255} list="suppliers" autoComplete="off" />
            <datalist id="suppliers">{suppliers.map(name => <option key={name} value={name} />)}</datalist>
            <div role="status" data-result className="rounded-2xl bg-soft p-4">
                <p className="text-xl font-extrabold">{came > 0 ? t('retail.stock_from_to', { from: current, to: plain(Number(current) + came) }) : t('catalogui.enter_came')}</p>
                {total !== null && <p className="mt-1">{t('catalogui.paid_total', { total: group(total.toFixed(2)), each: group((total / came).toFixed(2)) })}</p>}
            </div>
            {form.errors.receipt && <p role="alert" className="text-red-800">{t(form.errors.receipt)}</p>}
            <button data-save disabled={form.processing} className={buttonClass + ' min-h-15 w-full text-xl'}>{t(form.processing ? 'authui.working' : 'catalogui.save_stock')}</button>
            <Link className={quietClass + ' w-full'} href={backUrl}>{t('catalogui.cancel')}</Link>
            <Link className="inline-flex min-h-11 items-center underline" href={fullFormUrl}>{t('catalogui.full_delivery')}</Link>
        </form>
    </AccountLayout>;
}
