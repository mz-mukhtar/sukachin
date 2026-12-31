import { useForm } from '@inertiajs/react';
import PublicPage, { Box } from '../../Components/Public';
import { ProductImage } from '../../Components/ListingCard';
import Stepper from '../../Components/Stepper';
import { bigClass, buttonClass, Card, Icon } from '../../Components/ui';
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

    return <PublicPage title="keep.action" back={`/shops/${shop.id}/products/${product.id}`} width="middle">
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14">
            <Card flush className="flex items-center overflow-hidden md:block"><span className="block size-28 shrink-0 overflow-hidden md:aspect-square md:size-auto"><ProductImage url={product.card ?? product.image_url} backup={product.card && product.image_url} name={product.name} fallback={t('home.imageUnavailable')} /></span>
                <span className="block min-w-0 p-4 wrap-anywhere md:p-6"><span className="block text-lg leading-snug font-semibold md:text-xl">{product.name}</span><span className="num mt-1 block text-2xl md:text-3xl">{birr(product.price)} <span className="etb">ETB{product.unit === 'kg' && ' / ' + t('unit.kg')}</span></span><span className="mt-1 block text-muted">{shop.name}</span></span></Card>
            <form onSubmit={submit} className="space-y-5">
                <div><p className="text-[0.9375rem] font-semibold">{t('keep.how_many')}</p>
                    <Stepper className="mt-1.5 w-fit" less={t('keep.less')} more={t('keep.more')} onLess={() => change(-step)} onMore={() => change(step)}>
                        <output data-quantity className="num min-w-20 text-center text-2xl">{quantity} {product.unit === 'kg' && unitName(t, 'kg')}</output></Stepper>
                    {form.errors.quantity && <p role="alert" className="mt-1.5 font-medium text-berbere">{t(form.errors.quantity)}</p>}
                </div>
                <Box name="name" label="keep.your_name" form={form} maxLength={80} autoComplete="name" required />
                <Box name="phone" label="keep.your_phone" help="keep.only_shop" form={form} type="tel" inputMode="tel" maxLength={40} autoComplete="tel" placeholder="09" required />
                <div className="flex gap-3.5 rounded-panel bg-sun-soft p-4"><Icon name="clock" className="mt-0.5" /><p><span className="block font-semibold">{t('keep.for_hours', { n: hours })}</span>{t('keep.pay_at_shop', { total: birr(total) })}</p></div>
                <button disabled={form.processing} className={buttonClass + bigClass}>{t(form.processing ? 'authui.working' : 'keep.action')}</button>
            </form>
        </div>
    </PublicPage>;
}
