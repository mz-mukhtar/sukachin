import { Link, useForm, usePage } from '@inertiajs/react';
import PublicPage, { Box } from '../../Components/Public';
import { buttonClass, Chip, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

export default function Apply({ plan }) {
    const { t } = useTranslation();
    const { status } = usePage().props;
    const form = useForm({ name: '', phone: '', shop_name: '', place: '', plan, email: '', website: '' });
    const submit = event => { event.preventDefault(); if (!form.processing) form.post('/apply', { preserveScroll: true }); };

    if (status === 'apply.sent') {
        return <PublicPage title="apply.title" back="/prices">
            <section role="status" className="space-y-2 rounded-2xl bg-white p-5"><h2 className="text-2xl font-extrabold">{t('apply.sent')}</h2><p className="text-lg">{t('apply.next')}</p></section>
            <Link className={quietClass + ' w-full'} href="/">{t('apply.other_shops')}</Link>
        </PublicPage>;
    }

    return <PublicPage title="apply.title" back="/prices">
        <form onSubmit={submit} noValidate className="space-y-4">
            <Box name="name" label="apply.your_name" form={form} maxLength={150} autoComplete="name" />
            <Box name="phone" label="apply.your_phone" form={form} type="tel" inputMode="tel" maxLength={40} autoComplete="tel" placeholder="09" />
            <Box name="shop_name" label="apply.shop_name" form={form} maxLength={150} />
            <Box name="place" label="apply.place" form={form} maxLength={200} />
            <fieldset><legend className="text-base font-bold">{t('apply.which_plan')}</legend>
                <div className="mt-1.5 grid grid-cols-2 gap-2">{['basic', 'premium'].map(name => <Chip key={name} pressed={form.data.plan === name} onClick={() => form.setData('plan', name)} className="!rounded-[14px] min-h-14">{t('apply.' + name)}</Chip>)}</div>
            </fieldset>
            <Box name="email" label="apply.email" form={form} type="email" maxLength={254} autoComplete="email" />
            <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={form.data.website} onChange={event => form.setData('website', event.target.value)} />
            <p className="text-sm text-muted">{t('apply.free_note')}</p>
            <button disabled={form.processing} className={buttonClass + ' min-h-15 w-full text-xl'}>{t(form.processing ? 'authui.working' : 'apply.call_me')}</button>
        </form>
    </PublicPage>;
}
