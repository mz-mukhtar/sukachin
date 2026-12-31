import { useForm, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import AccountLayout, { Field, Submit } from '../../Components/AccountLayout';
import PasswordField from '../../Components/PasswordField';
import { send } from '../../Components/Retail';
import { useTranslation } from '../../hooks/useTranslation';
import { takeRecoveryLink } from '../../recoveryLink';

/** Their first time: the link has proven the email, so only a phone number and a password are asked for. */
export default function Invitation() {
    const { accountRoutes } = usePage().props;
    const { t } = useTranslation();
    const [link] = useState(takeRecoveryLink);
    const [who, setWho] = useState(null);
    const form = useForm({ email: link.email, token: link.token, phone: '', password: '', password_confirmation: '' });
    form.dontRemember('password', 'password_confirmation', 'token');

    useEffect(() => {
        if (!link.email || !link.token) return;
        send('/invitation/who', link).then(setWho, () => {});
    }, [link]);
    function submit(event) {
        event.preventDefault();
        form.post(accountRoutes.invitation, { onFinish: () => form.reset('password', 'password_confirmation') });
    }

    return <AccountLayout title={who ? 'authui.welcome' : 'authui.set_up'} titleValues={who ? { name: who.name } : undefined}>
        <form onSubmit={submit} className="space-y-5">
            {who && <p className="text-lg">{t('authui.added_you', { shop: who.shop, job: t('adminui.role_' + who.role) })}</p>}
            {form.errors.token && <p role="alert" className="rounded-tile bg-berbere-soft p-3 text-berbere">{t(form.errors.token)}</p>}
            <Field name="email" label="authui.email" type="email" required readOnly value={form.data.email} onChange={() => {}} error={form.errors.email} />
            {who && <p className="-mt-3 text-sm font-medium text-brand">{t('authui.email_confirmed')}</p>}
            <div><Field name="phone" label="authui.your_phone" type="tel" maxLength={40} autoComplete="tel" value={form.data.phone} onChange={event => form.setData('phone', event.target.value)} error={form.errors.phone} />
                <p className="mt-1.5 text-sm text-muted">{t('authui.phone_help')}</p></div>
            <PasswordField name="password" label="authui.choose_password" required maxLength={128} autoComplete="new-password" value={form.data.password} onChange={value => form.setData('password', value)} error={form.errors.password} />
            <p className="-mt-3 text-sm text-muted">{t('authui.password_rules')}</p>
            <PasswordField name="password_confirmation" label="authui.confirm_password" required maxLength={128} autoComplete="new-password" value={form.data.password_confirmation} onChange={value => form.setData('password_confirmation', value)} />
            <Submit processing={form.processing} label="authui.start" />
        </form>
    </AccountLayout>;
}
