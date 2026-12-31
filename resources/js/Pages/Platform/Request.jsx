import { Link, router } from '@inertiajs/react';
import AccountLayout, { Field } from '../../Components/AccountLayout';
import { Errors, Password, useAdminForm } from '../../Components/Administration';
import { buttonClass, Chip, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { clock, day } from '../../dates';

export default function Request({ request, plans, freeUntil, freeUsed, askedBefore, operationKey, actions }) {
    const { t } = useTranslation();
    const form = useAdminForm({ operation_key: operationKey, plan: request.plan, owner_email: request.email ?? '' });
    const price = plans.find(plan => plan.slug === form.data.plan)?.price;
    const submit = event => { event.preventDefault(); if (!form.processing) form.post(actions.open, { onFinish: () => form.reset('current_password') }); };

    return <AccountLayout title="adminui.one_request">
        <div className="space-y-4">
            <section className="space-y-2 rounded-2xl bg-soft p-4">
                <h2 className="text-2xl font-extrabold wrap-anywhere">{request.shop}</h2>
                <p className="text-lg font-bold">{request.name}, {request.phone}</p>
                <p className="wrap-anywhere">{request.place} · {t('adminui.asked_at', { date: day(request.asked), time: clock(request.asked) })}</p>
                {askedBefore > 0 && <p data-asked-before className="rounded-xl bg-amber-100 p-2 font-semibold">{t('adminui.asked_before', { n: askedBefore })}</p>}
                <a className={quietClass + ' w-full bg-white'} href={'tel:' + request.phone}>{t('adminui.call')}</a>
            </section>
            {request.status === 'declined' ? <p>{t('adminui.said_no')}</p> : <form onSubmit={submit} className="space-y-4">
                <Errors form={form} />
                {freeUsed && <p role="alert" className="rounded-xl bg-amber-100 p-3 font-semibold">{t('adminui.free_used')}</p>}
                <fieldset><legend className="font-extrabold">{t('adminui.agreed')}</legend>
                    <div className="mt-1 grid grid-cols-2 gap-2">{plans.map(plan => <Chip key={plan.slug} pressed={form.data.plan === plan.slug} className="min-h-12 !rounded-[14px]" onClick={() => form.setData('plan', plan.slug)}>{plan.name}</Chip>)}</div></fieldset>
                <p><span className="block text-lg font-bold">{t('adminui.free_until', { date: day(freeUntil) })}</span><span className="text-muted">{t('adminui.then_price', { price })}</span></p>
                <Field name="owner_email" label="adminui.owner_email" type="email" required value={form.data.owner_email} error={form.errors.owner_email} onChange={event => form.setData('owner_email', event.target.value)} />
                <Password form={form} />
                <button data-open disabled={form.processing || freeUsed} className={buttonClass + ' min-h-15 w-full text-xl'}>{t(form.processing ? 'authui.working' : 'adminui.open_free')}</button>
                <button type="button" data-decline className={quietClass + ' w-full'} onClick={() => window.confirm(t('adminui.decline_sure')) && router.post(actions.decline)}>{t('adminui.not_wanted')}</button>
            </form>}
            <Link className="inline-flex min-h-11 items-center underline" href={actions.back}>{t('adminui.requests')}</Link>
        </div>
    </AccountLayout>;
}
