import { Link, useForm } from '@inertiajs/react';
import { useLayoutEffect, useRef } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import AddProduct from '../../../Components/AddProduct';
import { Input, buttonClass, quietClass } from '../../../Components/Catalog';
import ProductDetails from '../../../Components/ProductDetails';
import ProductPhoto from '../../../Components/ProductPhoto';
import { useTranslation } from '../../../hooks/useTranslation';

export default function ProductForm(props) {
    return props.product ? <EditProduct {...props} /> : <AddProduct {...props} />;
}

function EditProduct({ product, categories, action, mediaAvailable }) {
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
        form.patch(action);
    }
    // A new photo changes the version; the next save must carry it.
    useLayoutEffect(() => { form.setData('lock_version', product.lock_version); }, [product.lock_version]);
    useLayoutEffect(() => {
        const fields = Object.keys(form.errors);
        if (!fields.length || fields.includes('operation')) return;
        (element.current?.querySelector('[aria-invalid=true]') || summary.current)?.focus();
    }, [form.errors]);

    return <AccountLayout title="catalogui.edit_product" wide>
        {product.archived ? <p>{t('catalogui.archived_edit')}</p> : <div className="max-w-2xl space-y-5">
            <ProductPhoto product={product} mediaAvailable={mediaAvailable} />
            <form ref={element} noValidate onSubmit={submit} className="space-y-5">
                {Object.keys(form.errors).length > 0 && <p ref={summary} tabIndex={-1} role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{t('owner.check_fields')}</p>}
                <Input name="name" label="owner.product_name" form={form} required maxLength={255} />
                <div className="grid gap-5 sm:grid-cols-2">
                    <Input name="selling_price" form={form} required inputMode="decimal" placeholder="125.50" />
                    <Input name="unit" form={form}>
                        <option value="pcs">{t('catalogui.pcs')}</option><option value="kg">{t('catalogui.kg')}</option>
                        {!['pcs', 'kg'].includes(product.unit) && <option>{product.unit}</option>}
                    </Input>
                </div>
                <Input name="sku" form={form} required maxLength={64} hint="catalogui.code_help" />
                <Input name="warn_below" form={form} inputMode="decimal" />
                <ProductDetails form={form} categories={categories} product={product} panel={optional} open={hasDetails} />
                <div className="flex flex-wrap gap-3"><button disabled={form.processing} className={buttonClass}>{t(form.processing ? 'authui.working' : 'catalogui.save')}</button>
                    <Link className={quietClass} href={product.url}>{t('catalogui.cancel')}</Link></div>
            </form>
        </div>}
    </AccountLayout>;
}
