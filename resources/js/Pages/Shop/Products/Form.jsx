import { Link, useForm } from '@inertiajs/react';
import { useLayoutEffect, useRef } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import AddProduct from '../../../Components/AddProduct';
import { Input, buttonClass, quietClass } from '../../../Components/Catalog';
import ProductDetails from '../../../Components/ProductDetails';
import { categoryChoice } from '../../../categoryChoice';
import ProductPhoto from '../../../Components/ProductPhoto';
import { Card, stickyEnd, Notice } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export default function ProductForm(props) {
    return props.product ? <EditProduct {...props} /> : <AddProduct {...props} />;
}

function EditProduct({ product, categories, added, shopKind, action, mediaAvailable }) {
    const { t } = useTranslation();
    const optional = useRef(null);
    const element = useRef(null);
    const summary = useRef(null);
    const form = useForm({
        name: product.name, selling_price: product.selling_price, unit: product.unit,
        sku: product.sku ?? '', description: product.description ?? '', barcode: product.barcode ?? '',
        category_id: product.category_id ?? '', specifications: product.specifications, warn_below: product.warn_below ?? '',
        lock_version: product.lock_version,
    });
    const hasDetails = Boolean(product.description || product.category_id || product.barcode || product.specifications.length);
    function submit(event) {
        event.preventDefault();
        if (form.processing) return;
        form.transform(data => categoryChoice(data, t));
        form.patch(action);
    }
    // A new photo changes the version; the next save must carry it.
    useLayoutEffect(() => { form.setData('lock_version', product.lock_version); }, [product.lock_version]);
    useLayoutEffect(() => {
        const fields = Object.keys(form.errors);
        if (!fields.length || fields.includes('operation')) return;
        (element.current?.querySelector('[aria-invalid=true]') || summary.current)?.focus();
    }, [form.errors]);

    return <AccountLayout title="catalogui.edit_product" back={product.url} wide>
        {product.archived ? <Notice as="p">{t('catalogui.archived_edit')}</Notice> : <div className="mx-auto grid max-w-5xl items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-6">
            <ProductPhoto product={product} mediaAvailable={mediaAvailable} />
            <form ref={element} noValidate onSubmit={submit} className="min-w-0 space-y-4">
                {Object.keys(form.errors).length > 0 && <Notice as="p" ref={summary} tone="bad" tabIndex={-1} role="alert">{t('owner.check_fields')}</Notice>}
                <Card className="space-y-5">
                    <Input name="name" label="owner.product_name" form={form} required maxLength={255} />
                    <div className="grid grid-cols-2 gap-3 sm:gap-5">
                        <Input name="selling_price" form={form} required inputMode="decimal" placeholder="125.50" className="num text-xl" />
                        <Input name="unit" form={form}>
                            <option value="pcs">{t('catalogui.pcs')}</option><option value="kg">{t('catalogui.kg')}</option>
                            {!['pcs', 'kg'].includes(product.unit) && <option>{product.unit}</option>}
                        </Input>
                    </div>
                    <Input name="warn_below" form={form} inputMode="decimal" />
                </Card>
                <ProductDetails form={form} categories={categories} added={added} shopKind={shopKind} product={product} panel={optional} open={hasDetails}>
                    <Input name="sku" form={form} required maxLength={64} hint="catalogui.code_help" />
                </ProductDetails>
                <div className={stickyEnd}><button disabled={form.processing} className={buttonClass + ' min-h-14 text-lg'}>{t(form.processing ? 'authui.working' : 'catalogui.save')}</button>
                    <Link className={quietClass + ' min-h-14'} href={product.url}>{t('catalogui.cancel')}</Link></div>
            </form>
        </div>}
    </AccountLayout>;
}
