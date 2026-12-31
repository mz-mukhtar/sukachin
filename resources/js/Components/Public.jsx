import { Head, Link } from '@inertiajs/react';
import { useEffect } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { birr } from '../format';
import { iconClass } from './ui';

export function Language({ light = false }) {
    const { t, locale, changeLocale } = useTranslation();

    return <div role="group" aria-label={t('home.language')} className={'flex shrink-0 rounded-[14px] p-0.5 ' + (light ? 'bg-brand-dark' : 'bg-soft')}>
        {[['en', 'EN'], ['am', 'አማ'], ['om', 'OM']].map(([code, label]) => <button key={code} type="button" aria-pressed={locale === code} onClick={() => changeLocale(code)}
            className={'h-11 min-w-11 rounded-[11px] px-2 text-[15px] font-bold ' + (locale === code ? 'bg-white text-ink' : light ? 'text-white' : 'text-muted')}>{label}</button>)}
    </div>;
}

/** A plain public page: a way back, a title, and the words. */
export default function PublicPage({ title, back = '/', children }) {
    const { t, locale } = useTranslation();
    useEffect(() => { document.documentElement.lang = locale; }, [locale]);

    return <div className="min-h-screen bg-page text-ink">
        <Head title={t(title)} />
        <header className="border-b border-line bg-white"><div className="mx-auto flex max-w-xl items-center gap-1 px-2 py-2">
            <Link href={back} aria-label={t('buy.back')} className={iconClass}><span aria-hidden="true" className="text-3xl leading-none">‹</span></Link>
            <h1 className="min-w-0 flex-1 text-xl font-extrabold wrap-anywhere">{t(title)}</h1>
            <Language />
        </div></header>
        <main className="mx-auto max-w-xl space-y-4 p-4 pb-10">{children}</main>
    </div>;
}

/** A large labelled box for the public forms, with the server's complaint under it. */
export function Box({ label, help, name, form, ...props }) {
    const { t } = useTranslation();
    const error = form.errors[name];

    return <label className="block text-base font-bold">{t(label)}
        <input name={name} value={form.data[name]} onChange={event => form.setData(name, event.target.value)} aria-invalid={!!error}
            className="mt-1.5 block h-14 w-full rounded-[14px] border border-stone-400 bg-white px-4 text-lg font-normal" {...props} />
        {help && <span className="mt-1 block text-sm font-normal text-muted">{t(help)}</span>}
        {error && <span role="alert" className="mt-1 block text-sm text-red-700">{t(error)}</span>}
    </label>;
}

export const amount = value => birr(value) + ' ETB';
