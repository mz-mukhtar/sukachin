import AccountLayout, { Field } from '../../Components/AccountLayout';
import { Errors, Password, PlanReadiness, useAdminForm } from '../../Components/Administration';
import { buttonClass, Chip } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

/** A short form: the shop, its owner and a plan. The first month is free and the owner gets the link. */
export default function CreateShop({ plans, operationKey }) {
    const { t } = useTranslation();
    const form = useAdminForm({ operation_key: operationKey, name: '', owner_name: '', phone: '', owner_email: '', plan_id: plans[0]?.id ?? '', free_month: true });
    const submit = event => { event.preventDefault(); if (!form.processing) form.post('/platform/shops', { onFinish: () => form.reset('current_password') }); };
    const field = (name, label, type = 'text') => <Field name={name} label={label} type={type} required value={form.data[name]} error={form.errors[name]} onChange={event => form.setData(name, event.target.value)} />;

    return <AccountLayout title="adminui.create_shop"><PlanReadiness plans={plans} />
        <form onSubmit={submit} className="max-w-2xl space-y-4"><Errors form={form} />
            {field('name', 'adminui.shop_name')}
            {field('owner_name', 'adminui.owner_name')}
            {field('phone', 'adminui.owner_phone', 'tel')}
            {field('owner_email', 'adminui.owner_email', 'email')}
            <fieldset><legend className="font-bold">{t('adminui.plan')}</legend>
                <div className="mt-1 grid grid-cols-2 gap-2">{plans.map(plan => <Chip key={plan.id} data-plan={plan.id} pressed={form.data.plan_id === plan.id} className="min-h-12 !rounded-[14px]" onClick={() => form.setData('plan_id', plan.id)}>{plan.name}</Chip>)}</div></fieldset>
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="free_month" checked={form.data.free_month} onChange={event => form.setData('free_month', event.target.checked)} />{t('adminui.first_month_free')}</label>
            <p className="text-sm text-muted">{t('adminui.link_help')}</p>
            <Password form={form} />
            <button data-save disabled={form.processing} className={buttonClass + ' min-h-15 w-full text-xl'}>{t(form.processing ? 'authui.working' : 'adminui.send_link')}</button>
        </form>
    </AccountLayout>;
}
