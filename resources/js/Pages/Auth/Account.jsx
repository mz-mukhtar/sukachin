import { Link, router, useForm, usePage } from '@inertiajs/react';
import AccountLayout, { Field, Submit } from '../../Components/AccountLayout';
import PasswordField from '../../Components/PasswordField';
import { bigClass, buttonClass, Card, Cloth, dangerClass, Icon, More, Notice, quietClass } from '../../Components/ui';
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

    return <More title={<span className="flex items-center gap-2.5"><Icon name="phone" size={20} className="text-muted" />{t('authui.change_phone')}</span>} summary={{ 'data-change-phone': true }}>
        <form onSubmit={submit} className="space-y-4">
            <Field name="phone" label="authui.new_phone" type="tel" required maxLength={40} autoComplete="tel" value={form.data.phone} onChange={event => form.setData('phone', event.target.value)} error={form.errors.phone} />
            <PasswordField name="current_password" label="authui.password" required maxLength={512} autoComplete="current-password" value={form.data.current_password} onChange={value => form.setData('current_password', value)} />
            {form.errors.current_password && <p role="alert" className="text-sm font-medium text-berbere">{t(form.errors.current_password)}</p>}
            <Submit processing={form.processing} label="adminui.save" />
        </form>
    </More>;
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
            <Card>
                <div className="flex items-center gap-4"><span aria-hidden="true" className="block size-16 shrink-0 overflow-hidden rounded-full"><Cloth name={account.name} /></span><div className="min-w-0"><p className="text-xl leading-snug font-bold wrap-anywhere">{account.name}</p><p className="text-muted wrap-anywhere">{t(platform ? 'work.platform_role' : 'adminui.role_' + role)}{shopName && `, ${shopName}`}</p></div></div>
                <dl className="mt-4 divide-y divide-line border-t border-line">
                    {[['phone', signInPhone ?? t('authui.no_phone_yet'), 'authui.phone_you_use'], ['message', account.email, 'authui.email_confirmed']].map(([icon, value, label]) => <div key={icon} className="flex items-center gap-3.5 py-3"><Icon name={icon} className="text-muted" /><div className="flex min-w-0 flex-col-reverse"><dt className="text-sm text-muted">{t(label)}</dt><dd className="font-semibold wrap-anywhere">{value}</dd></div></div>)}
                </dl>
            </Card>
            {!platform && notices[accessStatus] && <Notice as="p">{t(notices[accessStatus])}</Notice>}
            {shopUrl && <Link href={shopUrl} className={buttonClass + bigClass}><Icon name="store" />{t('owner.open')}</Link>}
            <ChangePhone />
            <Card className="space-y-2"><button type="button" data-password-link className={quietClass + ' w-full'} onClick={() => router.post('/account/password-link', {}, { preserveScroll: true })}>{t('authui.change_password')}</button>
                <p className="text-[0.9375rem] text-muted">{t('authui.link_by_email')}</p></Card>
            <Card className="space-y-3"><h2 className="text-lg font-bold">{t('authui.lost_phone')}</h2>
                <button type="button" data-sign-out-others className={dangerClass + ' w-full'} onClick={async () => {
                    // This phone keeps its messages; it names itself so only the others are turned off.
                    const subscription = await current().catch(() => null);
                    router.post('/account/sign-out-others', subscription ? { endpoint: subscription.endpoint } : {}, { preserveScroll: true });
                }}>{t('authui.sign_out_others')}</button></Card>
        </div>
    </AccountLayout>;
}
