import { useForm } from '@inertiajs/react';
import PublicPage, { Box, amount } from '../../Components/Public';
import { ProductImage } from '../../Components/ListingCard';
import { buttonClass, Card, iconClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { birr, unitName } from '../../format';

export default function Keep({ shop, product, hours, most, action }) {
    const { t } = useTranslation();
    const form = useForm({ name: '', phone: '', quantity: '1' });
    const quantity = Number(form.data.quantity) || 1;
    const step = product.unit === 'kg' ? 0.5 : 1;
    const change = by => form.setData('quantity', String(Math.min(most, Math.max(step, quantity + by))));
    const total = (Math.round(Number(product.price) * quantity * 100) / 100).toFixed(2);
    const submit = event => { event.preventDefault(); if (!form.processing) form.post(action, { preserveScroll: true }); };

    return <PublicPage title="keep.action" back={`/shops/${shop.id}/products/${product.id}`}>
        <Card className="flex items-center gap-3"><span className="size-20 shrink-0 overflow-hidden rounded-xl bg-tint"><ProductImage url={product.card ?? product.image_url} backup={product.card && product.image_url} name="" fallback={t('home.imageUnavailable')} /></span>
            <span className="min-w-0 wrap-anywhere"><span className="block text-lg font-bold">{product.name}</span><span className="block text-xl font-extrabold">{amount(product.price)}{product.unit === 'kg' && ' / ' + t('unit.kg')}</span><span className="block text-muted">{shop.name}</span></span></Card>
        <form onSubmit={submit} className="space-y-4">
            <div><p className="font-bold">{t('keep.how_many')}</p>
                <div className="mt-1.5 flex items-center gap-4">
                    <button type="button" aria-label={t('keep.less')} onClick={() => change(-step)} className={iconClass + ' bg-soft text-3xl font-bold'}>−</button>
                    <output data-quantity className="min-w-16 text-center text-2xl font-extrabold">{quantity} {product.unit === 'kg' && unitName(t, 'kg')}</output>
                    <button type="button" aria-label={t('keep.more')} onClick={() => change(step)} className={iconClass + ' bg-soft text-3xl font-bold'}>+</button>
                </div>
                {form.errors.quantity && <p role="alert" className="mt-1 text-red-700">{t(form.errors.quantity)}</p>}
            </div>
            <Box name="name" label="keep.your_name" form={form} maxLength={80} autoComplete="name" required />
            <Box name="phone" label="keep.your_phone" help="keep.only_shop" form={form} type="tel" inputMode="tel" maxLength={40} autoComplete="tel" placeholder="09" required />
            <p className="rounded-2xl bg-amber-100 p-4"><span className="block font-extrabold">{t('keep.for_hours', { n: hours })}</span>{t('keep.pay_at_shop', { total: birr(total) })}</p>
            <button disabled={form.processing} className={buttonClass + ' min-h-15 w-full text-xl'}>{t(form.processing ? 'authui.working' : 'keep.action')}</button>
        </form>
    </PublicPage>;
}
