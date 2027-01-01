import { useForm, usePage } from '@inertiajs/react';
import { Field } from './AccountLayout';
import { buttonClass, dangerClass, Notice } from './ui';
import { useTranslation } from '../hooks/useTranslation';

export function useAdminForm(data) {
    const form = useForm({ ...data, current_password: '' });
    form.dontRemember('current_password');
    return form;
}
export function Password({ form }) {
    const { t } = useTranslation();
    const path = usePage().url;
    const platform = path.startsWith('/platform');
    return <div><Field name="current_password" label={platform ? "work.password" : "adminui.current_password"} type="password" required autoComplete="current-password" value={form.data.current_password} onChange={e => form.setData('current_password', e.target.value)} error={form.errors.current_password} />{path.startsWith('/platform/shops/create') && <p className="mt-1.5 text-sm text-muted">{t('work.confirm_help')}</p>}</div>;
}
export function Errors({ form }) {
    const { t } = useTranslation();
    const errors = Object.values(form.errors).flat();

    return errors.length > 0 && <Notice tone="bad" role="alert">{errors.map((error, index) => <p key={index}>{t(typeof error === 'string' && (error.startsWith('adminui.') || error.startsWith('authui.')) ? error : 'adminui.invalid_input')}</p>)}</Notice>;
}
/** Shown only when the database has not been updated yet, so no shop can be opened or paid for. */
export function PlanReadiness({ plans }) {
    const { t } = useTranslation();

    return plans.length === 0 && <Notice as="p" role="status" className="mb-5">{t('work.plan_setup')}</Notice>;
}
export function EndDateField({ form }) {
    const { timeZone } = usePage().props;

    return <div><Field name="ends_at" label="adminui.ends_at" type="datetime-local" value={form.data.ends_at ?? ''} onChange={e => form.setData('ends_at', e.target.value)} error={form.errors.ends_at} /><p className="mt-1.5 text-sm text-muted">{timeZone}</p></div>;
}
export function InvitationActions({ url, canResend = true, canCancel = true }) {
    const { t } = useTranslation();
    const form = useAdminForm({ action: 'resend' });
    function submit(event) { event.preventDefault(); const action = event.nativeEvent.submitter?.value ?? 'resend'; form.transform(data => ({ ...data, action })); form.post(url, { preserveScroll: true, onFinish: () => form.reset('current_password') }); }

    return <form onSubmit={submit} className="mt-4 space-y-4"><Errors form={form} /><Password form={form} /><div className="flex flex-wrap gap-2.5"><button name="action" value="resend" disabled={form.processing || !canResend} className={buttonClass}>{t('adminui.resend')}</button><button name="action" value="cancel" disabled={form.processing || !canCancel} className={dangerClass}>{t('adminui.cancel')}</button></div></form>;
}
