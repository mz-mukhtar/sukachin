import { useForm, usePage } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { Errors, buttonClass, quietClass } from '../../Components/Catalog';
import { Badge, bigClass, Card, Icon, Notice } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

export default function CatalogImport({ preview, routes, categories }) {
    const { t } = useTranslation();
    const upload = useForm({ file: null });
    const commit = useForm({ confirm: false });
    const keys = ['sku', 'name', 'category', 'selling_price'];

    return <AccountLayout title="catalogui.import" back={usePage().props.navigation?.some(link => link.label === 'adminui.settings') ? '/shop/settings/tools' : '/shop/products'} wide intro={t('catalogui.import_help')} actions={<><a href={routes.template} className={quietClass}><Icon name="file" size={19} />{t('catalogui.template')}</a><a href={routes.export} className={quietClass}><Icon name="save" size={19} />{t('catalogui.export')}</a></>}>
        <Errors errors={{ ...usePage().props.errors, ...upload.errors, ...commit.errors }} />
        {categories.length > 0 && <p data-categories className="mb-4 wrap-anywhere"><span className="text-muted">{t('catalogui.your_categories')}</span> <strong>{categories.join(', ')}</strong></p>}
        <form onSubmit={e => { e.preventDefault(); upload.post(routes.upload, { forceFormData: true }); }}><Card className="space-y-4">
            <label className="relative flex min-h-40 flex-col items-center justify-center gap-2 rounded-tile border-2 border-dashed border-brand/45 bg-tint/60 p-5 text-center font-semibold text-brand-dark focus-within:outline-3 focus-within:outline-brand hover:bg-tint"><Icon name="file" size={36} />{upload.data.file?.name ?? t('catalogui.file')}
                <input type="file" name="file" accept=".csv,text/csv" required className="sr-only" onChange={e => upload.setData('file', e.target.files[0])} /></label>
            <button disabled={upload.processing || !upload.data.file} className={buttonClass + bigClass + ' sm:w-auto sm:px-8'}>{t(upload.processing ? 'authui.working' : 'catalogui.preview')}</button></Card></form>
        {preview && <section className="mt-8 space-y-4"><div className="flex flex-wrap items-center gap-3"><h2 className="text-2xl font-bold">{t('catalogui.preview')} ({preview.rows.length})</h2><Badge tone={preview.status === 'committed' ? 'good' : 'wait'}>{t(preview.status === 'committed' ? 'catalogui.imported' : 'catalogui.preview')}</Badge></div>
            {preview.errors.length > 0 && <Notice as="div" tone="bad" role="alert"><ul className="space-y-1">{preview.errors.map((error, index) => <li key={index}>{t('catalogui.row')} {error.row}: {t(error.message)} {error.fields.map(field => t('catalogui.' + field)).join(', ')}</li>)}</ul></Notice>}
            <div className="table-wrap"><table className="table"><thead><tr>{keys.map(key => <th key={key}>{t(`catalogui.${key}`)}</th>)}</tr></thead><tbody>{preview.rows.map((row, index) => <tr key={index}>{keys.map(key => <td key={key} className="max-w-64">{row[key]}</td>)}</tr>)}</tbody></table></div>
            {preview.status === 'preview' && !preview.errors.length && <form onSubmit={e => { e.preventDefault(); commit.post(routes.commit); }} className="space-y-4"><label className="flex items-start gap-3"><input type="checkbox" name="confirm" required checked={commit.data.confirm} onChange={e => commit.setData('confirm', e.target.checked)} />{t('catalogui.confirm_import')}</label><button className={buttonClass + bigClass + ' sm:w-auto sm:px-8'} disabled={commit.processing || !commit.data.confirm}>{t(commit.processing ? 'authui.working' : 'catalogui.commit')}</button></form>}</section>}
    </AccountLayout>;
}
