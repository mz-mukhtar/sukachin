import { useForm, usePage } from '@inertiajs/react';
import { useRef, useState } from 'react';
import AccountLayout from '../../Components/AccountLayout';
import CategoryPicker from '../../Components/CategoryPicker';
import { Cloth, formEnd, Icon } from '../../Components/ui';
import { dialogClass, Empty, Errors, filterLabel, Input, Lifecycle, Pagination, Search, buttonClass, quietClass, inputClass } from '../../Components/Catalog';
import { useTranslation } from '../../hooks/useTranslation';

export default function CatalogResources({ kind, records, filters, canManage, action, indexUrl, added = [], shopKind }) {
    const { t } = useTranslation();
    const [editing, setEditing] = useState(null);
    const dialog = useRef(null);
    const fields = kind === 'category' ? ['name', 'description'] : ['name', 'contact_person', 'phone', 'email', 'address', 'notes'];
    const form = useForm(Object.fromEntries(fields.map(field => [field, ''])));
    function open(record = null) { setEditing(record); form.clearErrors(); form.setData({ ...Object.fromEntries(fields.map(field => [field, record?.[field] || ''])), ...(record ? { lock_version: record.lock_version } : {}) }); dialog.current.showModal(); }
    function save(e) { e.preventDefault(); form[editing ? 'patch' : 'post'](editing?.action || action, { onSuccess: () => dialog.current.close() }); }
    const category = kind === 'category';
    const create = t(category ? 'catalogui.create_category' : 'catalogui.create_supplier');
    const contact = record => [record.contact_person && ['person', record.contact_person], record.phone && ['phone', record.phone, 'tel:'], record.email && ['message', record.email, 'mailto:'], record.address && ['pin', record.address], record.notes && ['list', record.notes]].filter(Boolean);

    return <AccountLayout title={category ? 'catalogui.categories' : 'catalogui.suppliers'} wide actions={canManage && <button data-create className={buttonClass} onClick={() => open()}><Icon name="plus" size={20} />{create}</button>}>
        <Errors errors={usePage().props.errors} />
        <Search url={indexUrl} filters={filters}>{form => <label className={filterLabel}>{t('catalogui.status')}<select value={form.data.archived || '0'} onChange={e => form.setData('archived', e.target.value)} className={inputClass}><option value="0">{t('catalogui.active')}</option><option value="1">{t('catalogui.archived')}</option></select></label>}</Search>
        {records.data.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{records.data.map(record => <article key={record.id} className="flex min-w-0 flex-col rounded-panel bg-white shadow-card p-4 sm:p-5">
            <div className="flex items-start gap-3.5"><span className="block size-13 shrink-0 overflow-hidden rounded-tile"><Cloth name={record.name} /></span><div className="min-w-0 flex-1"><h2 className="text-lg leading-snug font-bold break-words">{record.name}</h2>
                <p className="text-[0.9375rem] text-muted">{category ? `${t('catalogui.products')}: ${record.products_count}` : `${t('catalogui.receipt_references')}: ${record.inventory_batches_count}`}</p></div></div>
            {category ? record.description && <p className="mt-3 break-words text-muted">{record.description}</p>
                : <ul className="mt-3 space-y-1.5 text-[0.9375rem]">{contact(record).map(([icon, value, scheme]) => <li key={icon} className="flex gap-2.5"><Icon name={icon} size={18} className="mt-0.5 text-muted" />{scheme ? <a className="min-w-0 wrap-anywhere hover:underline" href={scheme + value}>{value}</a> : <span className="min-w-0 wrap-anywhere whitespace-pre-wrap">{value}</span>}</li>)}</ul>}
            {canManage && <div className="mt-auto flex flex-wrap gap-2 pt-4">{!record.archived && <button className={quietClass} onClick={() => open(record)}><Icon name="edit" size={18} />{t('catalogui.edit')}</button>}<Lifecycle record={record} /></div>}</article>)}</div> : <Empty icon={category ? 'tag' : 'truck'} />}<Pagination links={records.links} />
        <dialog ref={dialog} className={dialogClass} aria-labelledby="resource-title">{category && !editing ? <CategoryPicker action={action} added={added} shopKind={shopKind} close={() => dialog.current.close()} /> : <form onSubmit={save} className="space-y-5"><h2 id="resource-title" className="text-2xl font-bold">{editing ? t('catalogui.edit') : create}</h2><Errors errors={form.errors} />{fields.map(field => <Input key={field} name={field} form={form} type={field === 'email' ? 'email' : 'text'} multiline={['notes', 'description'].includes(field)} maxLength={field === 'notes' ? 4000 : 255} required={field === 'name'} />)}
            <div className={formEnd}><button className={buttonClass} disabled={form.processing}>{t(form.processing ? 'authui.working' : 'catalogui.save')}</button><button type="button" className={quietClass} onClick={() => dialog.current.close()}>{t('catalogui.cancel')}</button></div></form>}</dialog></AccountLayout>;
}
