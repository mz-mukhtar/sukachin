import { Link, router, useForm, usePage } from '@inertiajs/react';
import AccountLayout, { Field, Submit } from '../../Components/AccountLayout';
import PasswordField from '../../Components/PasswordField';
import { buttonClass, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { current } from '../../phoneMessages';

function ChangePhone() {
    const { t } = useTranslation();
    const form = useForm({ phone: '', current_password: '' });
    form.dontRemember('current_password');
    function submit(event) {
        event.preventDefault();
        form.post('/account/phone', { preserveScroll: true, onSuccess: () => form.reset(), onFinish: () => form.reset('current_password') });
    }

    return <details className="rounded-[14px] border border-line px-4"><summary data-change-phone className="cursor-pointer py-3 font-semibold">{t('authui.change_phone')}</summary>
        <form onSubmit={submit} className="space-y-4 pb-4">
            <Field name="phone" label="authui.new_phone" type="tel" required maxLength={40} autoComplete="tel" value={form.data.phone} onChange={event => form.setData('phone', event.target.value)} error={form.errors.phone} />
            <PasswordField name="current_password" label="authui.password" required maxLength={512} autoComplete="current-password" value={form.data.current_password} onChange={value => form.setData('current_password', value)} />
            {form.errors.current_password && <p role="alert" className="text-sm text-red-700">{t(form.errors.current_password)}</p>}
            <Submit processing={form.processing} label="adminui.save" />
        </form>
    </details>;
}

export default function Account({ accessStatus, shopUrl, shopName, role, signInPhone }) {
    const { account, navigation } = usePage().props;
    const { t } = useTranslation();
    const platform = navigation.some(link => link.label === 'adminui.platform');
    const notices = {
        pending: 'adminui.pending_notice', suspended: 'adminui.suspended_notice',
        unassigned: 'owner.unassigned', plan_blocked: 'owner.plan_blocked',
        expired: shopUrl ? 'owner.read_only' : 'owner.plan_blocked', active: shopUrl ? null : 'owner.denied',
    };

    return <AccountLayout title="authui.account">
        <div className="space-y-4">
            <dl className="divide-y divide-line">
                <div className="py-2"><dt className="text-lg font-bold wrap-anywhere">{account.name}</dt><dd className="text-muted">{t(platform ? 'work.platform_role' : 'adminui.role_' + role)}{shopName && ` · ${shopName}`}</dd></div>
                <div className="py-2"><dt className="font-bold">{signInPhone ?? t('authui.no_phone_yet')}</dt><dd className="text-muted">{t('authui.phone_you_use')}</dd></div>
                <div className="py-2"><dt className="font-bold wrap-anywhere">{account.email}</dt><dd className="text-muted">{t('authui.email_confirmed')}</dd></div>
            </dl>
            {!platform && notices[accessStatus] && <p className="rounded-lg bg-stone-100 p-4">{t(notices[accessStatus])}</p>}
            {shopUrl && <Link href={shopUrl} className={`${buttonClass} w-full`}>{t('owner.open')}</Link>}
            <ChangePhone />
            <section className="space-y-1"><button type="button" data-password-link className={quietClass + ' w-full'} onClick={() => router.post('/account/password-link', {}, { preserveScroll: true })}>{t('authui.change_password')}</button>
                <p className="text-sm text-muted">{t('authui.link_by_email')}</p></section>
            <section className="space-y-1"><h2 className="font-bold">{t('authui.lost_phone')}</h2>
                <button type="button" data-sign-out-others className={quietClass + ' w-full'} onClick={async () => {
                    // This phone keeps its messages; it names itself so only the others are turned off.
                    const subscription = await current().catch(() => null);
                    router.post('/account/sign-out-others', subscription ? { endpoint: subscription.endpoint } : {}, { preserveScroll: true });
                }}>{t('authui.sign_out_others')}</button></section>
        </div>
    </AccountLayout>;
}
