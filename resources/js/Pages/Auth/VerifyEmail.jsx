import { Link, useForm, usePage } from '@inertiajs/react';
import AccountLayout, { Field, Submit } from '../../Components/AccountLayout';
import { linkClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

export default function VerifyEmail() {
    const { account, accountRoutes } = usePage().props;
    const { t } = useTranslation();
    const form = useForm({ code: '' });
    const send = useForm({});
    form.dontRemember('code');
    return <AccountLayout title="authui.verify"><p className="mb-6 break-words text-muted">{t('authui.verify_intro')} <strong className="text-ink">{account.email}</strong></p>
        <form className="mb-6" onSubmit={e => { e.preventDefault(); send.post(accountRoutes.sendCode); }}><Submit processing={send.processing} label="authui.send_code" />{send.errors.code && <p role="alert" className="mt-2 text-sm font-medium text-berbere">{t(send.errors.code)}</p>}</form>
        <form className="space-y-5" onSubmit={e => { e.preventDefault(); form.post(accountRoutes.verifyCode, { onFinish: () => form.reset('code') }); }}>
            <Field name="code" label="authui.code" required inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} autoComplete="one-time-code" style={{ fontSize: '1.75rem', letterSpacing: '0.35em' }} value={form.data.code} onChange={e => form.setData('code', e.target.value)} error={form.errors.code} />
            <Submit processing={form.processing} label="authui.verify" />
        </form><Link href={accountRoutes.logout} method="post" as="button" className={linkClass + ' mt-5 self-start'}>{t('authui.logout')}</Link>
    </AccountLayout>;
}
