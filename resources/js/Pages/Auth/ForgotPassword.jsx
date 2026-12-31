import { Link, useForm, usePage } from '@inertiajs/react';
import AccountLayout, { Field, Submit } from '../../Components/AccountLayout';
import { Icon, linkClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

export default function ForgotPassword() {
    const { accountRoutes, status } = usePage().props;
    const { t } = useTranslation();
    const form = useForm({ email: '' });
    // The same answer is shown whether or not there is such an account.
    const sent = status === 'authui.recovery_sent';

    return <AccountLayout title={sent ? 'authui.look_in_email' : 'authui.forgot'}>
        {sent ? <p className="mb-6 text-lg">{t('authui.press_the_link')}</p> : <>
            <p className="mb-6 text-muted">{t('authui.recovery_intro')}</p>
            <form className="space-y-5" onSubmit={event => { event.preventDefault(); form.post(accountRoutes.forgot); }}>
                <Field name="email" label="authui.email" type="email" required maxLength={254} autoComplete="email" value={form.data.email} onChange={event => form.setData('email', event.target.value)} error={form.errors.email} />
                <Submit processing={form.processing} label="authui.send_link" />
            </form>
            <p className="mt-5 text-[0.9375rem] text-muted">{t('authui.lost_email')}</p>
        </>}
        <Link href={accountRoutes.login} className={linkClass + ' mt-4 self-start'}><Icon name="back" size={18} />{t('authui.back_to_login')}</Link>
    </AccountLayout>;
}
