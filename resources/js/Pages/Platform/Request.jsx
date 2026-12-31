import { router } from '@inertiajs/react';
import AccountLayout, { Field } from '../../Components/AccountLayout';
import { Errors, Password, useAdminForm } from '../../Components/Administration';
import { bigClass, buttonClass, Card, Chip, dangerClass, Icon, Notice } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { clock, day } from '../../dates';

export default function Request({ request, plans, freeUntil, freeUsed, askedBefore, operationKey, actions }) {
    const { t } = useTranslation();
    const form = useAdminForm({ operation_key: operationKey, plan: request.plan, owner_email: request.email ?? '' });
    const price = plans.find(plan => plan.slug === form.data.plan)?.price;
    const submit = event => { event.preventDefault(); if (!form.processing) form.post(actions.open, { onFinish: () => form.reset('current_password') }); };

    return <AccountLayout title="adminui.one_request" back={actions.back} wide>
        <div className="grid items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-8">
            <Card flush className="overflow-hidden"><div className="p-5"><h2 className="text-2xl leading-tight font-bold wrap-anywhere">{request.shop}</h2>
                <p className="mt-3 text-lg font-semibold">{request.name}</p><p className="num text-2xl">{request.phone}</p>
                <p className="mt-3 flex gap-2 text-muted"><Icon name="pin" size={19} className="mt-0.5" /><span className="wrap-anywhere">{request.place}</span></p><p className="mt-1 flex gap-2 text-muted"><Icon name="clock" size={19} className="mt-0.5" />{t('adminui.asked_at', { date: day(request.asked), time: clock(request.asked) })}</p>
                {askedBefore > 0 && <Notice as="p" data-asked-before className="mt-4">{t('adminui.asked_before', { n: askedBefore })}</Notice>}
                <a className={buttonClass + bigClass + ' mt-5'} href={'tel:' + request.phone}><Icon name="phone" />{t('adminui.call')}</a></div>
            </Card>
            {request.status === 'declined' ? <Notice as="p" tone="plain">{t('adminui.said_no')}</Notice> : <Card><form onSubmit={submit} className="space-y-5">
                <Errors form={form} />
                {freeUsed && <Notice as="p" role="alert" className="font-semibold">{t('adminui.free_used')}</Notice>}
                <fieldset><legend className="text-lg font-bold">{t('adminui.agreed')}</legend>
                    <div className="mt-2 grid grid-cols-2 gap-2.5">{plans.map(plan => <Chip key={plan.slug} pressed={form.data.plan === plan.slug} className="min-h-13! rounded-tile!" onClick={() => form.setData('plan', plan.slug)}>{plan.name}</Chip>)}</div></fieldset>
                <p><span className="block text-lg font-semibold">{t('adminui.free_until', { date: day(freeUntil) })}</span><span className="text-muted">{t('adminui.then_price', { price })}</span></p>
                <Field name="owner_email" label="adminui.owner_email" type="email" required value={form.data.owner_email} error={form.errors.owner_email} onChange={event => form.setData('owner_email', event.target.value)} />
                <Password form={form} />
                <button data-open disabled={form.processing || freeUsed} className={buttonClass + bigClass}>{t(form.processing ? 'authui.working' : 'adminui.open_free')}</button>
                <button type="button" data-decline className={dangerClass + ' w-full'} onClick={() => window.confirm(t('adminui.decline_sure')) && router.post(actions.decline)}>{t('adminui.not_wanted')}</button>
            </form></Card>}
        </div>
    </AccountLayout>;
}
