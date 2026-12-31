import { Link, useForm } from '@inertiajs/react';
import { useId, useRef } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { bigClass, buttonClass, dangerClass, Empty as Nothing, Icon, inputClass, More, Notice, Picture, quietClass } from './ui';

export { inputClass, buttonClass, quietClass };

export function Errors({ errors: all = {} }) {
    const { t } = useTranslation();
    // The frame around the screen already says what went wrong with the action itself.
    const errors = Object.fromEntries(Object.entries(all).filter(([key]) => key !== 'operation'));
    const name = key => t(`catalogui.${key.split('.')[0]}`).startsWith('catalogui.') ? t('catalogui.field') : t(`catalogui.${key.split('.')[0]}`);

    return Object.keys(errors).length > 0 && <Notice tone="bad" role="alert" className="my-4"><ul className="space-y-1">{Object.entries(errors).map(([key, value]) =>
        <li key={key}>{name(key)}: {t(value.startsWith('catalogui.') || value.startsWith('adminui.') || value.startsWith('authui.') ? value : 'catalogui.invalid')}</li>)}</ul></Notice>;
}

export function Input({ name, label, form, type = 'text', multiline = false, children, hint, className = '', ...props }) {
    const { t } = useTranslation();
    const id = useId();
    const error = form.errors[name];
    const Component = children ? 'select' : multiline ? 'textarea' : 'input';

    return <div className="min-w-0">
        <label htmlFor={id} className="block text-[0.9375rem] font-semibold">{t(label || `catalogui.${name}`)}</label>
        <Component id={id} name={name} type={Component === 'input' ? type : undefined}
            value={form.data[name] ?? ''} onChange={e => form.setData(name, e.target.value)}
            aria-invalid={!!error} aria-describedby={error || hint ? `${id}-help` : undefined} className={`${inputClass} mt-1.5 ${className}`} {...props}>{children}</Component>
        {(error || hint) && <p id={`${id}-help`} className={`mt-1.5 text-sm ${error ? 'font-medium text-berbere' : 'text-muted'}`}>
            {t(error ? (/^(catalogui|inventory|retail)\.\w+$/.test(error) ? error : 'catalogui.invalid') : hint)}</p>}
    </div>;
}

export function Pagination({ links = [] }) {
    const { t } = useTranslation();
    if (links.filter(link => link.url).length < 2) return null;

    return <nav aria-label={t('catalogui.pagination')} className="mt-5 flex flex-wrap gap-1.5">{links.map((link, i) => link.url ? <Link key={i} href={link.url} aria-current={link.active ? 'page' : undefined}
        className={`${link.active ? buttonClass : quietClass} min-w-11 px-3`}>{i === 0 ? <><Icon name="back" size={18} />{t('catalogui.previous')}</> : i === links.length - 1 ? <>{t('catalogui.next')}<Icon name="next" size={18} /></> : link.label}</Link> : null)}</nav>;
}

/** One search box, with the ways to narrow the list folded away until they are wanted. */
export function Search({ url, filters, children }) {
    const { t } = useTranslation();
    const form = useForm({ search: filters.search || '', ...filters });
    const fields = typeof children === 'function' ? children(form) : children;
    // With nothing chosen the server sends an empty list, which has a `sort` of its own.
    const filtered = Boolean(filters.category || (filters.archived && filters.archived !== '0') || (filters.status && filters.status !== 'active') || (typeof filters.sort === 'string' && filters.sort !== 'name'));

    return <form onSubmit={e => { e.preventDefault(); form.get(url, { preserveState: true }); }} className="mb-4">
        <div className="flex gap-2"><label className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-control bg-white pl-3.5 ring-1 ring-line focus-within:ring-2 focus-within:ring-brand"><Icon name="search" size={20} className="text-muted" /><span className="sr-only">{t('catalogui.search')}</span>
            <input name="search" maxLength={100} placeholder={t('catalogui.search')} className="h-12 w-full min-w-0 bg-transparent pr-3 placeholder:text-muted focus:outline-none" value={form.data.search} onChange={e => form.setData('search', e.target.value)} /></label>
            <button aria-label={t('directory.find')} className={quietClass + ' max-sm:sr-only'} disabled={form.processing}>{t('directory.find')}</button></div>
        {fields && <More bare open={filtered || undefined} title={<span className="inline-flex items-center gap-2 text-[0.9375rem] text-muted"><Icon name="settings" size={18} />{t('work.filter_options')}</span>} inside="pb-2">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] items-end gap-3">{fields}<button className={quietClass + ' min-h-12'} disabled={form.processing}>{t('catalogui.filter')}</button></div></More>}
    </form>;
}
export const filterLabel = 'min-w-0 text-[0.9375rem] font-semibold [&>select]:mt-1.5 [&>select]:font-normal';

export function Empty({ icon, action }) {
    const { t } = useTranslation();

    return <Nothing icon={icon} action={action}>{t('catalogui.empty')}</Nothing>;
}

export const dialogClass = 'm-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-3xl bg-white p-6 sm:p-7';

export function Lifecycle({ record }) {
    const { t } = useTranslation();
    const dialog = useRef(null);
    const form = useForm({ lock_version: record.lock_version, archived: !record.archived });
    function submit(e) {
        e.preventDefault();
        form.transform(() => ({ lock_version: record.lock_version, archived: !record.archived })); form.post(record.lifecycle_url, { onSuccess: () => dialog.current?.close() });
    }

    return <><button type="button" className={record.archived ? quietClass : dangerClass} onClick={() => dialog.current.showModal()}>{t(record.archived ? 'catalogui.restore' : 'catalogui.archive')}</button>
        <dialog ref={dialog} className={dialogClass} aria-labelledby={`confirm-${record.id}`}><form onSubmit={submit} className="space-y-4"><h2 id={`confirm-${record.id}`} className="text-2xl font-bold wrap-anywhere">{t(record.archived ? 'catalogui.restore' : 'catalogui.archive')}: {record.name}</h2><p className="text-muted">{t('catalogui.archive_help')}</p><Errors errors={form.errors} />
            <button disabled={form.processing} className={buttonClass + bigClass}>{t(form.processing ? 'authui.working' : 'catalogui.confirm')}</button><button type="button" className={quietClass + ' w-full'} onClick={() => dialog.current.close()}>{t('catalogui.cancel')}</button></form></dialog></>;
}

export function ProductPicture({ src, name }) {
    const { t } = useTranslation();

    return <Picture key={src} url={src} name={name} alt={name} fallback={t('catalogui.no_image')} />;
}
