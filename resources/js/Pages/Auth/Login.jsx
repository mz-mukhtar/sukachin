import { Link, useForm, usePage } from '@inertiajs/react';
import AccountLayout, { Field, Submit } from '../../Components/AccountLayout';
import PasswordField from '../../Components/PasswordField';
import { useTranslation } from '../../hooks/useTranslation';

export default function Login() {
    const { accountRoutes } = usePage().props;
    const { t } = useTranslation();
    const form = useForm({ email: '', password: '', own_phone: false });
    form.dontRemember('password');
    function submit(event) { event.preventDefault(); form.post(accountRoutes.login, { onFinish: () => form.reset('password') }); }

    return <AccountLayout title="authui.login"><form onSubmit={submit} className="space-y-5">
        <Field name="email" label="authui.phone_or_email" type="text" required maxLength={254} autoComplete="username" autoCapitalize="none" spellCheck={false} value={form.data.email} onChange={event => form.setData('email', event.target.value)} error={form.errors.email} />
        <PasswordField name="password" label="authui.password" required maxLength={512} autoComplete="current-password" value={form.data.password} onChange={value => form.setData('password', value)} error={form.errors.password} />
        <label className="flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" name="own_phone" className="size-6" checked={form.data.own_phone} onChange={event => form.setData('own_phone', event.target.checked)} />{t('authui.own_phone')}</label>
        <p className="-mt-4 text-sm text-stone-600">{t('authui.own_phone_help')}</p>
        <Submit processing={form.processing} label="authui.login" />
        <div><Link href={accountRoutes.forgot} className="inline-flex min-h-11 items-center font-semibold text-emerald-800 underline">{t('authui.forgot')}</Link>
            <p className="text-sm text-stone-600">{t('authui.link_by_email')}</p></div>
        <Link href={accountRoutes.home} className="inline-flex min-h-11 items-center text-sm underline">{t('authui.only_look')}</Link>
    </form></AccountLayout>;
}
