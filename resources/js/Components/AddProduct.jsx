import { Link, useForm } from '@inertiajs/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import AccountLayout from './AccountLayout';
import { Input } from './Catalog';
import ProductDetails from './ProductDetails';
import { categoryChoice } from '../categoryChoice';
import Switch from './Switch';
import { buttonClass, Card, stickyEnd, Icon, Notice, quietClass } from './ui';
import { group } from '../format';
import { useTranslation } from '../hooks/useTranslation';
import shrinkImage from '../shrinkImage';

const words = value => group(value.toFixed(2).replace(/\.00$/, ''));
const amount = text => /^\d+(\.\d{1,2})?$/.test(text.trim()) ? Math.round(Number(text) * 100) : null;

/** Only the name, the price and the photo must be given. On a computer the photo stays beside the form. */
export default function AddProduct({ categories, added, shopKind, permissions, action, indexUrl, mediaAvailable, canStock }) {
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
        form.transform(data => categoryChoice(data, t));
        form.post(action, { forceFormData: true });
    }

    return <AccountLayout title="catalogui.create_product" back={indexUrl} wide>
        <form ref={element} noValidate onSubmit={submit} className="mx-auto max-w-5xl">
            {Object.keys(form.errors).length > 0 && !form.errors.operation && <Notice as="p" ref={summary} tone="bad" tabIndex={-1} role="alert" className="mb-4">{t('owner.check_fields')}</Notice>}
            <div className="grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-6">
                {mediaAvailable ? <div className="lg:sticky lg:top-24">
                    <label data-photo className="relative flex min-h-40 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-panel border-2 border-dashed border-brand/45 bg-tint/60 p-4 text-center font-semibold text-brand-dark focus-within:outline-3 focus-within:outline-brand hover:bg-tint lg:aspect-square">
                        {preview ? <img src={preview} alt="" className="absolute inset-0 size-full bg-white object-contain" /> : <Icon name="camera" size={38} />}
                        <span className={preview ? 'absolute right-3 bottom-3 rounded-full bg-white px-4 py-2 text-[0.9375rem] shadow-lg' : 'text-lg'}>{t(preview ? 'catalogui.change_photo' : 'catalogui.take_photo')}</span>
                        <input type="file" name="image" accept="image/*" className="sr-only" aria-invalid={!!form.errors.image} onChange={choose} />
                    </label>
                    {photoState === 'preparing' && <p role="status" className="mt-2 text-sm">{t('catalogui.image_preparing')}</p>}
                    {photoState === 'unreadable' && <p role="alert" className="mt-2 text-sm font-medium text-berbere">{t('catalogui.image_unreadable')}</p>}
                    {form.errors.image && <p role="alert" className="mt-2 text-sm font-medium text-berbere">{t(form.errors.image)}</p>}
                </div> : <Notice as="p" role="status">{t('catalogui.no_photo_tool')}</Notice>}
                <div className="min-w-0 space-y-4">
                    <Card className="space-y-5">
                        <Input name="name" label="owner.product_name" form={form} maxLength={255} autoComplete="off" />
                        <div className="grid grid-cols-2 items-end gap-3 sm:gap-5">
                            <Input name="selling_price" label="catalogui.sell_for" form={form} inputMode="decimal" autoComplete="off" className="num text-xl" />
                            {canStock && <Input name="unit_cost" label="catalogui.you_paid" form={form} inputMode="decimal" autoComplete="off" className="num text-xl" />}
                        </div>
                        {gain !== null && <Notice as="p" role="status" data-gain tone={gain > 0 ? 'good' : 'bad'} className="font-semibold">
                            {gain > 0 ? t('catalogui.earn', { amount: words(gain) }) : gain === 0 ? t('catalogui.earn_nothing') : t('catalogui.lose', { amount: words(-gain) })}</Notice>}
                        {canStock && <Input name="quantity" label="catalogui.how_many" form={form} inputMode="decimal" autoComplete="off" className="num text-xl" />}
                        {hasStock && cost === null && <p role="status" className="text-sm font-medium text-berbere">{t('retail.cost_needed')}</p>}
                        {permissions.publish && <div className="border-t border-line pt-2"><Switch name="is_published_publicly" label={t('catalogui.show_buyers')} checked={form.data.is_published_publicly} onChange={value => form.setData('is_published_publicly', value)} /></div>}
                    </Card>
                    <ProductDetails form={form} categories={categories} added={added} shopKind={shopKind} panel={panel}>
                        <div className="grid gap-5 sm:grid-cols-2"><Input name="unit" form={form}><option value="pcs">{t('catalogui.pcs')}</option><option value="kg">{t('catalogui.kg')}</option></Input>
                            <Input name="sku" form={form} maxLength={64} hint="catalogui.code_auto" autoComplete="off" /></div>
                        <Input name="warn_below" label="catalogui.warn_at" form={form} inputMode="decimal" autoComplete="off" />
                    </ProductDetails>
                    <div className={stickyEnd}><button data-save disabled={form.processing} className={buttonClass + ' min-h-14 text-lg'}>{t(form.processing ? 'authui.working' : 'catalogui.save_product')}</button>
                        <Link className={quietClass + ' min-h-14'} href={indexUrl}>{t('catalogui.cancel')}</Link></div>
                </div>
            </div>
        </form>
    </AccountLayout>;
}
