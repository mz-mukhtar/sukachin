import { useLayoutEffect } from 'react';
import { Input, quietClass } from './Catalog';
import { Icon, More } from './ui';
import { goodsFor } from '../goods';
import { useTranslation } from '../hooks/useTranslation';

const inside = ['unit', 'sku', 'warn_below', 'description', 'category_id', 'barcode', 'specifications'];

/** The part of a product form nobody has to fill in. It opens by itself when something in it was refused. */
export default function ProductDetails({ form, categories, added = [], shopKind, product, panel, open, children }) {
    const { t } = useTranslation();
    useLayoutEffect(() => {
        if (Object.keys(form.errors).some(key => inside.includes(key.split('.')[0]))) panel.current.open = true;
    }, [form.errors, panel]);
    function specification(index, key, value) {
        form.setData('specifications', form.data.specifications.map((row, i) => i === index ? { ...row, [key]: value } : row));
    }

    return <More ref={panel} open={open || undefined} title={t('owner.optional')} inside="space-y-5 pb-5">
        {children}
        <Input name="description" form={form} multiline rows={3} maxLength={8000} />
        <div className="grid gap-5 sm:grid-cols-2">
            <Input name="category_id" label="catalogui.category" form={form}>
                <option value="">{t('catalogui.none')}</option>
                {product?.category_id && !categories.some(c => c.id === product.category_id) && <option value={product.category_id}>{product.category_name}</option>}
                {categories.length > 0 && <optgroup label={t('pick.yours')}>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</optgroup>}
                <optgroup label={t('pick.ready')}>{goodsFor(shopKind).filter(key => !added.includes(key)).map(key => <option key={key} value={'std:' + key}>{t('goods.' + key)}</option>)}</optgroup>
            </Input>
            <Input name="barcode" form={form} maxLength={64} />
        </div>
        <fieldset className="space-y-3"><legend className="text-[0.9375rem] font-semibold">{t('catalogui.specifications')}</legend>
            {form.errors.specifications && <p className="text-sm font-medium text-berbere">{t('catalogui.invalid_specs')}</p>}
            {form.data.specifications.map((spec, index) => <div key={index} className="grid items-end gap-2 rounded-tile bg-page p-3 sm:grid-cols-[1fr_1fr_auto]">
                {['key', 'value'].map(key => {
                    const name = `specifications.${index}.${key}`;

                    return <Input key={key} name={name} label={`catalogui.spec_${key}`} form={form} value={spec[key]}
                        onChange={e => specification(index, key, e.target.value)} maxLength={key === 'key' ? 40 : 200} />;
                })}
                <button type="button" className={quietClass + ' min-h-12'} onClick={() => form.setData('specifications', form.data.specifications.filter((_, i) => i !== index))}>{t('catalogui.remove')}</button>
            </div>)}
            <button type="button" disabled={form.data.specifications.length >= 20} className={quietClass}
                onClick={() => form.setData('specifications', [...form.data.specifications, { key: '', value: '' }])}><Icon name="plus" size={18} />{t('catalogui.add_spec')}</button>
        </fieldset>
    </More>;
}
