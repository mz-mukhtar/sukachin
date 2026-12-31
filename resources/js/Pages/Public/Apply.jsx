import { Link, useForm, usePage } from '@inertiajs/react';
import PublicPage, { Box } from '../../Components/Public';
import { bigClass, buttonClass, Card, Chip, Icon, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

export default function Apply({ plan }) {
    const { t } = useTranslation();
    const { status } = usePage().props;
    const form = useForm({ name: '', phone: '', shop_name: '', place: '', plan, email: '', website: '' });
    const submit = event => { event.preventDefault(); if (!form.processing) form.post('/apply', { preserveScroll: true }); };

    if (status === 'apply.sent') {
        return <PublicPage title="apply.title" back="/prices">
            <Card flush role="status" className="overflow-hidden"><div className="p-6 sm:p-8"><span className="grid size-14 place-items-center rounded-full bg-tint text-brand"><Icon name="check" size={30} weight={2.6} /></span><h2 className="mt-5 text-3xl font-bold">{t('apply.sent')}</h2><p className="mt-2 text-lg text-muted">{t('apply.next')}</p></div></Card>
            <Link className={quietClass + bigClass + ' mt-4'} href="/">{t('apply.other_shops')}</Link>
        </PublicPage>;
    }

    return <PublicPage title="apply.title" back="/prices" width="middle">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16">
            <form onSubmit={submit} noValidate className="space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                    <Box name="name" label="apply.your_name" form={form} maxLength={150} autoComplete="name" />
                    <Box name="phone" label="apply.your_phone" form={form} type="tel" inputMode="tel" maxLength={40} autoComplete="tel" placeholder="09" />
                    <Box name="shop_name" label="apply.shop_name" form={form} maxLength={150} />
                    <Box name="place" label="apply.place" form={form} maxLength={200} />
                </div>
                <fieldset><legend className="text-[0.9375rem] font-semibold">{t('apply.which_plan')}</legend>
                    <div className="mt-1.5 grid grid-cols-2 gap-2.5">{['basic', 'premium'].map(name => <Chip key={name} pressed={form.data.plan === name} onClick={() => form.setData('plan', name)} className="min-h-14! rounded-control! px-2! whitespace-normal!">{t('apply.' + name)}</Chip>)}</div>
                </fieldset>
                <Box name="email" label="apply.email" form={form} type="email" maxLength={254} autoComplete="email" />
                <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={form.data.website} onChange={event => form.setData('website', event.target.value)} />
                <button disabled={form.processing} className={buttonClass + bigClass}><Icon name="phone" size={20} />{t(form.processing ? 'authui.working' : 'apply.call_me')}</button>
                <p className="text-[0.9375rem] text-muted">{t('apply.free_note')}</p>
            </form>
            <aside className="max-lg:border-t max-lg:border-line max-lg:pt-8"><h2 className="text-xl font-bold">{t('public.how_to_start')}</h2>
                <ol className="mt-4 space-y-5">{[1, 2, 3, 4].map(step => <li key={step} className="flex gap-4"><span aria-hidden="true" className="num w-6 shrink-0 text-3xl leading-none text-brand">{step}</span>
                    <span><span className="block font-semibold">{t('public.step_' + step)}</span><span className="block text-[0.9375rem] text-muted">{t('public.step_' + step + '_text')}</span></span></li>)}</ol></aside>
        </div>
    </PublicPage>;
}
