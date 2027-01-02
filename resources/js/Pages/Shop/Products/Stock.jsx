import { Link, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { Input } from '../../../Components/Catalog';
import Stepper from '../../../Components/Stepper';
import LastPaid from '../../../Components/LastPaid';
import { bigClass, buttonClass, Card, Icon, linkClass, Notice, Picture, quietClass } from '../../../Components/ui';
import { group, unitName } from '../../../format';
import { useTranslation } from '../../../hooks/useTranslation';
import stepQuantity from '../../../quantity';

const number = text => /^\d+(\.\d{1,4})?$/.test(String(text).trim()) ? Number(text) : null;
const plain = value => String(Math.round(value * 1000) / 1000);

/** New stock without a supplier form: how many, what each cost, and optionally transport and who it came from. */
export default function Stock({ product, current, history, sells, suppliers, action, backUrl, fullFormUrl }) {
    const { t } = useTranslation();
    const [key] = useState(() => crypto.randomUUID());
    const { tools } = usePage().props;
    const form = useForm({ operation_key: key, quantity: '', unit_cost: '', transport: '', supplier_name: '' });
    const came = number(form.data.quantity), each = number(form.data.unit_cost), transport = number(form.data.transport) ?? 0;
    const total = came > 0 && each !== null ? came * each + transport : null;
    function submit(event) {
        event.preventDefault();
        if (!form.processing) form.post(action);
    }

    return <AccountLayout title="catalogui.new_stock" back={backUrl}>
        <form noValidate onSubmit={submit} className="space-y-4">
            <Card className="space-y-6">
                <div className="flex items-center gap-4">
                    <span className="block size-18 shrink-0 overflow-hidden rounded-tile"><Picture url={product.image_url} name={product.name} /></span>
                    <p className="min-w-0 wrap-anywhere"><span className="block text-xl leading-tight font-bold">{product.name}</span>
                        <span className="mt-1 block text-muted">{t('sell.in_stock', { n: current })} ({unitName(t, product.unit)})</span></p>
                </div>
                <div><label htmlFor="quantity" className="block text-lg font-semibold">{t('catalogui.how_many_came')}</label>
                    <Stepper className="mt-2" less={t('retail.one_less')} more={t('retail.one_more')} onLess={() => form.setData('quantity', stepQuantity(form.data.quantity || '0', -1))} onMore={() => form.setData('quantity', stepQuantity(form.data.quantity || '0', 1))}>
                        <input id="quantity" name="quantity" inputMode="decimal" autoComplete="off" aria-invalid={!!form.errors.quantity} className="num h-16 w-full min-w-0 rounded-control bg-transparent text-center text-4xl focus:bg-white focus:outline-2 focus:outline-brand" value={form.data.quantity} onChange={event => form.setData('quantity', event.target.value)} /></Stepper>
                    {form.errors.quantity && <p role="alert" className="mt-1.5 text-sm font-medium text-berbere">{t(form.errors.quantity)}</p>}
                </div>
                <div className="space-y-2.5"><div className="grid grid-cols-2 items-end gap-3 sm:gap-5">
                    <Input name="unit_cost" label="retail.paid_each" form={form} inputMode="decimal" autoComplete="off" className="num text-xl" />
                    <Input name="transport" label="catalogui.transport_if_any" form={form} inputMode="decimal" autoComplete="off" className="num text-xl" />
                </div>
                    <LastPaid history={history} sells={sells} unit={product.unit} value={form.data.unit_cost} onUse={price => form.setData('unit_cost', price)} /></div>
                {tools?.suppliers !== false && <><Input name="supplier_name" label="catalogui.bought_from" form={form} maxLength={255} list="suppliers" autoComplete="off" />
                    <datalist id="suppliers">{suppliers.map(name => <option key={name} value={name} />)}</datalist></>}
            </Card>
            <div role="status" data-result className={'rounded-panel p-5 ' + (came > 0 ? 'bg-forest text-white' : 'bg-soft')}>
                <p className={came > 0 ? 'text-2xl font-bold' : 'text-muted'}>{came > 0 ? t('retail.stock_from_to', { from: current, to: plain(Number(current) + came) }) : t('catalogui.enter_came')}</p>
                {total !== null && <p className="mt-1 opacity-85">{t('catalogui.paid_total', { total: group(total.toFixed(2)), each: group((total / came).toFixed(2)) })}</p>}
            </div>
            {form.errors.receipt && <Notice as="p" tone="bad" role="alert">{t(form.errors.receipt)}</Notice>}
            <button data-save disabled={form.processing} className={buttonClass + bigClass}>{t(form.processing ? 'authui.working' : 'catalogui.save_stock')}</button>
            <Link className={quietClass + ' w-full'} href={backUrl}>{t('catalogui.cancel')}</Link>
            <Link className={linkClass} href={fullFormUrl}><Icon name="truck" size={20} />{t('catalogui.full_delivery')}</Link>
        </form>
    </AccountLayout>;
}
