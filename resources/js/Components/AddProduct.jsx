import { Link, useForm } from '@inertiajs/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import AccountLayout from './AccountLayout';
import { Input } from './Catalog';
import ProductDetails from './ProductDetails';
import Switch from './Switch';
import { buttonClass, quietClass } from './ui';
import { group } from '../format';
import { useTranslation } from '../hooks/useTranslation';
import shrinkImage from '../shrinkImage';

const words = value => group(value.toFixed(2).replace(/\.00$/, ''));
const amount = text => /^\d+(\.\d{1,2})?$/.test(text.trim()) ? Math.round(Number(text) * 100) : null;

/** Only the name, the price and the photo must be given. Everything fits on one screen. */
export default function AddProduct({ categories, permissions, action, indexUrl, mediaAvailable, canStock }) {
    const { t } = useTranslation();
    const element = useRef(null), panel = useRef(null), summary = useRef(null);
    // One key for this screen, so a second tap or a lost reply cannot add the product twice.
    const [key] = useState(() => crypto.randomUUID());
    const [preview, setPreview] = useState(null), [photoState, setPhotoState] = useState(null);
    const form = useForm({
        operation_key: key, name: '', selling_price: '', image: null, unit: 'pcs', sku: '', barcode: '', description: '', category_id: '',
        specifications: [], warn_below: '', is_published_publicly: Boolean(permissions.publish), ...(canStock ? { quantity: '', unit_cost: '' } : {}),
    });
    const price = amount(form.data.selling_price), cost = canStock ? amount(form.data.unit_cost) : null;
    const gain = price !== null && cost !== null ? (price - cost) / 100 : null;
    const hasStock = canStock && Number(form.data.quantity) > 0;

    useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
    useLayoutEffect(() => {
        const fields = Object.keys(form.errors);
        if (fields.length && !fields.includes('operation')) (element.current?.querySelector('[aria-invalid=true]') || summary.current)?.focus();
    }, [form.errors]);

    async function choose(event) {
        const input = event.target, file = input.files[0];
        if (!file) return;
        setPhotoState('preparing');
        form.clearErrors('image');
        try {
            const smaller = await shrinkImage(file);
            if (input.files[0] !== file) return;
            form.setData('image', smaller);
            setPreview(URL.createObjectURL(smaller));
            setPhotoState(null);
        } catch {
            if (input.files[0] !== file) return;
            input.value = '';
            form.setData('image', null);
            setPreview(null);
            setPhotoState('unreadable');
        }
    }
    function submit(event) {
        event.preventDefault();
        if (form.processing || photoState === 'preparing') return;
        form.post(action, { forceFormData: true });
    }

    return <AccountLayout title="catalogui.create_product">
        <form ref={element} noValidate onSubmit={submit} className="space-y-4">
            {Object.keys(form.errors).length > 0 && !form.errors.operation && <p ref={summary} tabIndex={-1} role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{t('owner.check_fields')}</p>}
            {mediaAvailable ? <div>
                <label data-photo className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-[20px] border-2 border-dashed border-stone-400 bg-soft p-3 text-center text-lg font-bold focus-within:outline-2 focus-within:outline-emerald-700">
                    {preview && <img src={preview} alt="" className="h-36 w-full object-contain" />}
                    <span>{t(preview ? 'catalogui.change_photo' : 'catalogui.take_photo')}</span>
                    <input type="file" name="image" accept="image/*" className="sr-only" aria-invalid={!!form.errors.image} onChange={choose} />
                </label>
                {photoState === 'preparing' && <p role="status" className="mt-1 text-sm">{t('catalogui.image_preparing')}</p>}
                {photoState === 'unreadable' && <p role="alert" className="mt-1 text-sm text-red-800">{t('catalogui.image_unreadable')}</p>}
                {form.errors.image && <p role="alert" className="mt-1 text-sm font-semibold text-red-800">{t(form.errors.image)}</p>}
            </div> : <p role="status" className="rounded-lg bg-amber-100 p-3">{t('catalogui.no_photo_tool')}</p>}
            <Input name="name" label="owner.product_name" form={form} maxLength={255} autoComplete="off" />
            <div className="grid grid-cols-2 items-end gap-3">
                <Input name="selling_price" label="catalogui.sell_for" form={form} inputMode="decimal" autoComplete="off" />
                {canStock && <Input name="unit_cost" label="catalogui.you_paid" form={form} inputMode="decimal" autoComplete="off" />}
            </div>
            {gain !== null && <p role="status" data-gain className={'rounded-lg p-3 font-semibold ' + (gain > 0 ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-800')}>
                {gain > 0 ? t('catalogui.earn', { amount: words(gain) }) : gain === 0 ? t('catalogui.earn_nothing') : t('catalogui.lose', { amount: words(-gain) })}</p>}
            <div className="grid grid-cols-2 items-end gap-3">
                {canStock && <Input name="quantity" label="catalogui.how_many" form={form} inputMode="decimal" autoComplete="off" />}
                <Input name="warn_below" label="catalogui.warn_at" form={form} inputMode="decimal" autoComplete="off" />
            </div>
            {hasStock && cost === null && <p role="status" className="text-sm font-semibold text-red-800">{t('retail.cost_needed')}</p>}
            {permissions.publish && <Switch name="is_published_publicly" label={t('catalogui.show_buyers')} checked={form.data.is_published_publicly} onChange={value => form.setData('is_published_publicly', value)} />}
            <ProductDetails form={form} categories={categories} panel={panel}>
                <Input name="unit" form={form}><option value="pcs">{t('catalogui.pcs')}</option><option value="kg">{t('catalogui.kg')}</option></Input>
                <Input name="sku" form={form} maxLength={64} hint="catalogui.code_auto" autoComplete="off" />
            </ProductDetails>
            <button data-save disabled={form.processing} className={buttonClass + ' min-h-15 w-full text-xl'}>{t(form.processing ? 'authui.working' : 'catalogui.save_product')}</button>
            <Link className={quietClass + ' w-full'} href={indexUrl}>{t('catalogui.cancel')}</Link>
        </form>
    </AccountLayout>;
}
