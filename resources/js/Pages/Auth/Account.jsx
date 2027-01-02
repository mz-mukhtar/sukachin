import { Link, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout, { Field, Submit } from '../../Components/AccountLayout';
import PasswordField from '../../Components/PasswordField';
import { Language } from '../../Components/Public';
import { bigClass, buttonClass, Card, Cloth, dangerClass, Icon, More, Notice, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { current } from '../../phoneMessages';

/** The name and role, with the name changed in place. */
function Who({ role, children }) {
    const { account } = usePage().props;
    const { t } = useTranslation();
    const form = useForm({ name: account.name });
    const [open, setOpen] = useState(false);
    function submit(event) {
        event.preventDefault();
        form.post('/account/name', { preserveScroll: true, onSuccess: () => setOpen(false) });
    }

    return <Card>
        <div className="flex items-center gap-4"><span aria-hidden="true" className="block size-16 shrink-0 overflow-hidden rounded-full"><Cloth name={account.name} /></span><div className="min-w-0 flex-1"><p className="text-xl leading-snug font-bold wrap-anywhere">{account.name}</p><p className="text-muted wrap-anywhere">{role}</p></div>
            {!open && <button type="button" data-edit-name className={quietClass + ' shrink-0'} onClick={() => { form.setData('name', account.name); setOpen(true); }}><Icon name="edit" size={18} /><span className="max-sm:sr-only">{t('authui.edit_name')}</span></button>}</div>
        {open && <form onSubmit={submit} className="mt-4 space-y-3">
            <Field name="name" label="authui.your_name" required autoFocus maxLength={150} autoComplete="name" value={form.data.name} onChange={event => form.setData('name', event.target.value)} error={form.errors.name} />
            <div className="flex gap-2.5"><button className={buttonClass + ' flex-1'} disabled={form.processing}>{t(form.processing ? 'authui.working' : 'adminui.save')}</button><button type="button" className={quietClass} onClick={() => { form.clearErrors(); setOpen(false); }}>{t('authui.cancel')}</button></div>
        </form>}
        {children}
    </Card>;
}

/** How this phone or computer shows the app. A change applies at once. */
function Display() {
    const { t, calendar, changeCalendar } = useTranslation();
    const title = (icon, label) => <h2 className="mb-2 flex items-center gap-2.5 font-bold"><Icon name={icon} size={20} className="text-muted" />{t(label)}</h2>;

    return <Card className="space-y-5">
        <div data-language>{title('globe', 'home.language')}<Language full /></div>
        <div data-calendar>{title('calendar', 'msg.calendar')}
            <div role="group" aria-label={t('msg.calendar')} className="flex w-full rounded-control bg-soft p-0.5">
                {['ethiopian', 'gregorian'].map(name => <button key={name} type="button" data-value={name} aria-pressed={calendar === name}
                    onClick={() => { changeCalendar(name); router.reload(); }}
                    className={'h-12 flex-auto rounded-[0.5rem] px-2 text-[0.9375rem] font-semibold ' + (calendar === name ? 'bg-white text-ink shadow-card' : 'text-muted hover:text-ink')}>{t('msg.' + name)}</button>)}
            </div></div>
    </Card>;
}

function ChangePassword() {
    const { t } = useTranslation();
    const empty = { current_password: '', password: '', password_confirmation: '' };
    const form = useForm(empty);
    // The boxes are only on the page while this is open, so nothing fills them in unasked.
    const [open, setOpen] = useState(false);
    form.dontRemember('current_password', 'password', 'password_confirmation');
    async function submit(event) {
        event.preventDefault();
        if (form.processing) return;
        // This phone keeps its messages; it names itself so only the others are turned off.
        const subscription = await current().catch(() => null);
        form.transform(data => (subscription ? { ...data, endpoint: subscription.endpoint } : data));
        form.post('/account/password', { preserveScroll: true, onSuccess: () => form.setData(empty) });
    }
    const box = (name, label, autoComplete) => <PasswordField name={name} label={label} required maxLength={128} autoComplete={autoComplete} value={form.data[name]} error={form.errors[name]} onChange={value => form.setData(name, value)} />;

    return <More title={<span className="flex items-center gap-2.5"><Icon name="shield" size={20} className="text-muted" />{t('authui.change_password')}</span>} summary={{ 'data-change-password': true }} onToggle={event => setOpen(event.currentTarget.open)}>
        {open && <form onSubmit={submit} className="space-y-4">
            {box('current_password', 'authui.current_password', 'current-password')}
            {form.errors.current_password && <p role="alert" className="text-sm font-medium text-berbere">{t(form.errors.current_password)}</p>}
            {box('password', 'authui.new_password', 'new-password')}
            <p className="text-sm text-muted">{t('authui.password_rules')}</p>
            {box('password_confirmation', 'authui.confirm_password', 'new-password')}
            <Submit processing={form.processing} label="adminui.save" />
        </form>}
        <div className="mt-4 border-t border-line pt-4"><button type="button" data-password-link className={quietClass + ' w-full'} onClick={() => router.post('/account/password-link', {}, { preserveScroll: true })}>{t('authui.forgot_current')}</button>
            <p className="mt-2 text-[0.9375rem] text-muted">{t('authui.link_by_email')}</p></div>
    </More>;
}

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
            <Who role={t(platform ? 'work.platform_role' : 'adminui.role_' + role) + (shopName ? `, ${shopName}` : '')}>
                <dl className="mt-4 divide-y divide-line border-t border-line">
                    {[['phone', signInPhone ?? t('authui.no_phone_yet'), 'authui.phone_you_use'], ['message', account.email, 'authui.email_confirmed']].map(([icon, value, label]) => <div key={icon} className="flex items-center gap-3.5 py-3"><Icon name={icon} className="text-muted" /><div className="flex min-w-0 flex-col-reverse"><dt className="text-sm text-muted">{t(label)}</dt><dd className="font-semibold wrap-anywhere">{value}</dd></div></div>)}
                </dl>
            </Who>
            {!platform && notices[accessStatus] && <Notice as="p">{t(notices[accessStatus])}</Notice>}
            {shopUrl && <Link href={shopUrl} className={buttonClass + bigClass}><Icon name="store" />{t('owner.open')}</Link>}
            <Display />
            <ChangePhone />
            <ChangePassword />
            <Card className="space-y-3"><h2 className="text-lg font-bold">{t('authui.lost_phone')}</h2>
                <button type="button" data-sign-out-others className={dangerClass + ' w-full'} onClick={async () => {
                    // This phone keeps its messages; it names itself so only the others are turned off.
                    const subscription = await current().catch(() => null);
                    router.post('/account/sign-out-others', subscription ? { endpoint: subscription.endpoint } : {}, { preserveScroll: true });
                }}>{t('authui.sign_out_others')}</button></Card>
        </div>
    </AccountLayout>;
}
