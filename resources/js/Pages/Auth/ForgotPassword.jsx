import { Link, useForm, usePage } from '@inertiajs/react';
import AccountLayout, { Field, Submit } from '../../Components/AccountLayout';
import { useTranslation } from '../../hooks/useTranslation';

export default function ForgotPassword() {
    const { accountRoutes, status } = usePage().props;
    const { t } = useTranslation();
    const form = useForm({ email: '' });
    // The same answer is shown whether or not there is such an account.
    const sent = status === 'authui.recovery_sent';

    return <AccountLayout title={sent ? 'authui.look_in_email' : 'authui.forgot'}>
        {sent ? <p className="mb-5">{t('authui.press_the_link')}</p> : <>
            <p className="mb-5 leading-relaxed">{t('authui.recovery_intro')}</p>
            <form className="space-y-5" onSubmit={event => { event.preventDefault(); form.post(accountRoutes.forgot); }}>
                <Field name="email" label="authui.email" type="email" required maxLength={254} autoComplete="email" value={form.data.email} onChange={event => form.setData('email', event.target.value)} error={form.errors.email} />
                <Submit processing={form.processing} label="authui.send_link" />
            </form>
            <p className="mt-5 text-sm text-stone-600">{t('authui.lost_email')}</p>
        </>}
        <Link href={accountRoutes.login} className="mt-4 inline-flex min-h-11 items-center font-semibold text-emerald-800 underline">{t('authui.back_to_login')}</Link>
    </AccountLayout>;
}
