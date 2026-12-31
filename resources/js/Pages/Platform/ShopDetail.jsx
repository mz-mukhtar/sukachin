import { stamp } from '../../dates';
import { Link } from '@inertiajs/react';
import AccountLayout, { Field, Submit } from '../../Components/AccountLayout';
import { quietClass } from '../../Components/ui';
import { Errors, Password, PlanReadiness, PlanFields, InvitationActions, useAdminForm } from '../../Components/Administration';
import ShopPayments from '../../Components/ShopPayments';
import { useTranslation } from '../../hooks/useTranslation';

/** An owner who lost their email. The box must be ticked: this address is how the account is recovered. */
function ChangeEmail({ owner, url }) {
    const { t } = useTranslation();
    const form = useAdminForm({ owner_id: owner.id, email: '', identity_checked: false });
    const submit = event => { event.preventDefault(); form.post(url, { preserveScroll: true, onSuccess: () => form.setData({ owner_id: owner.id, email: '', identity_checked: false, current_password: '' }), onFinish: () => form.reset('current_password') }); };

    return <details className="mt-3 rounded-[14px] border border-line px-4"><summary data-change-email className="cursor-pointer py-3 font-semibold">{t('msg.change_email')}</summary>
        <form onSubmit={submit} className="space-y-3 pb-4">
            <Errors form={form} />
            <p className="text-sm wrap-anywhere">{owner.name} · {owner.email}</p>
            <Field name="email" label="msg.new_email" type="email" required value={form.data.email} error={form.errors.email} onChange={event => form.setData('email', event.target.value)} />
            <label className="flex gap-3 font-semibold"><input type="checkbox" name="identity_checked" checked={form.data.identity_checked} onChange={event => form.setData('identity_checked', event.target.checked)} />{t('msg.checked_who')}</label>
            <Password form={form} />
            <Submit processing={form.processing} label="msg.change_email" />
        </form>
    </details>;
}

export default function ShopDetail({ billing, shop, owners, invitation, readiness, events, plans, historicalPlans, actions }) {
    const { t } = useTranslation();
    const planName = id => historicalPlans[id] ?? String(id ?? '—');
    const eventDetails = event => { try { return JSON.parse(event.details) ?? {}; } catch { return {}; } };
    const status = useAdminForm({ status: 'active' });
    const plan = useAdminForm({ plan_id: shop.legacy_plan ? '' : shop.plan_id ?? '', ends_at: shop.assignment_ends_at?.slice(0,16) ?? '' });
    const ready = readiness.plan && readiness.owner;
    const inviteState = invitation ? (invitation.expired ? 'expired' : invitation.status) : 'no_invitation';
    const blocker = !readiness.plan ? 'adminui.plan_required' : !readiness.owner ? 'adminui.owner_required' : null;
    const notSent = invitation?.status === 'pending' && invitation.delivery !== 'sent';

    return <AccountLayout title="adminui.shop_details">
        <h2 className="mb-3 wrap-anywhere text-2xl font-extrabold">{shop.name}</h2>
        {notSent && <section role="alert" data-not-sent className="mb-4 rounded-2xl bg-amber-100 p-4"><p className="font-bold">{t('adminui.link_not_sent')}</p>{invitation.can_resend && <InvitationActions url={actions.invitation} canResend canCancel={false} />}</section>}
        <ShopPayments billing={billing} plans={plans} planId={shop.plan_id} ownerPhone={billing.phone} />
        <Link className={quietClass + ' mt-3 w-full'} href={actions.write}>{t('msg.write_shop')}</Link>
        {owners.length > 0 && <ChangeEmail owner={owners[0]} url={actions.ownerEmail} />}
        <details className="mt-6 border-t border-stone-200"><summary className="min-h-12 cursor-pointer py-3 font-bold">{t('adminui.more_about_shop')}</summary>
        <section className="my-4 rounded-xl border border-[#d1dfcf] bg-[#e9f0e4] p-4">
            <h3 className="font-semibold">{t('adminui.readiness')}</h3>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                {[
                    ['adminui.plan', readiness.expired ? t('adminui.expired_plan') : readiness.plan ? shop.assigned_plan : t('adminui.plan_required')],
                    ['adminui.invitation', t('adminui.'+inviteState)],
                    ['adminui.owner', t(readiness.owner ? 'adminui.owner_verified' : 'adminui.awaiting_owner')],
                    ['adminui.shop_status', t('adminui.'+shop.status)],
                ].map(([label,value]) => <div key={label}><dt className="text-sm text-stone-600">{t(label)}</dt><dd className="font-semibold">{value}</dd></div>)}
            </dl>
            {shop.legacy_plan && <p>{t('work.legacy')} · {shop.assigned_plan}</p>}
            {(!ready || shop.status !== 'active') && <a href={!readiness.plan?'#assignment':!readiness.owner?'#owner':'#access'} className="mt-3 inline-flex min-h-11 items-center font-semibold underline">{t(blocker ?? 'adminui.ready_activate')}</a>}
        </section>
        <div className="grid gap-7">
            <section id="owner"><h3 className="font-semibold">{t('adminui.owner')}</h3>
                {owners.map(owner => <div key={owner.email} className="mt-2 wrap-anywhere text-sm"><p>{owner.name} · {owner.email}{owner.phone && ' · ' + owner.phone}</p>
                    <p>{t(owner.active ? 'adminui.enabled' : 'adminui.disabled')} · {t(owner.verified ? 'adminui.verified' : 'adminui.unverified')}</p></div>)}
                {invitation?.status === 'pending' && <p className="mt-2 text-sm">{t('adminui.delivery')} · {t('adminui.'+(invitation.delivery ?? 'no_attempt'))}</p>}
                {(invitation?.can_resend || invitation?.can_cancel) && <details><summary className="market-action cursor-pointer border">{t('adminui.invitation')}</summary><InvitationActions url={actions.invitation} canResend={invitation.can_resend} canCancel={invitation.can_cancel}/></details>}
            </section>
            <section id="access"><h3 className="mb-2 font-semibold">{t('adminui.shop_status')}</h3>
                <p className="mb-3 text-sm">{t(shop.status === 'active' ? 'adminui.suspension_effect' : 'adminui.activation_effect')}</p>
                <details><summary className="market-action cursor-pointer border">{t('adminui.shop_status')}</summary><form className="space-y-4" onSubmit={e => {
                    e.preventDefault();
                    const value = e.nativeEvent.submitter.value;
                    status.transform(data => ({ ...data, status: value }));
                    status.post(actions.status, { onFinish: () => status.reset('current_password') });
                }}><Errors form={status}/><Password form={status}/>
                    <div className="flex flex-wrap gap-2">
                        {shop.status !== 'active' && <button name="status" value="active" disabled={status.processing || !ready} className="market-action bg-emerald-950 text-white disabled:opacity-50">{t('adminui.activate')}</button>}
                        {shop.status !== 'suspended' && <button name="status" value="suspended" disabled={status.processing} className="market-action border border-red-300 text-red-800">{t('adminui.suspend')}</button>}
                    </div>
                </form></details>
            </section>
            <section id="assignment"><h3 className="mb-4 font-semibold">{t('adminui.plan')}</h3>
                <PlanReadiness plans={plans}/><details><summary className="market-action cursor-pointer border">{t('adminui.assign_plan')}</summary><form className="space-y-4" onSubmit={e => { e.preventDefault(); plan.post(actions.plan, { onFinish: () => plan.reset('current_password') }); }}>
                    <Errors form={plan}/><PlanFields form={plan} plans={plans}/><Password form={plan}/><Submit processing={plan.processing} label="adminui.assign_plan"/>
                </form></details>
            </section>
            <section><h3 className="mb-4 font-semibold">{t('adminui.history')}</h3><ol className="space-y-3 text-sm">{events.map((event, i) => { const details = eventDetails(event); return <li key={i} className="rounded-lg bg-stone-50 p-3"><p>{t(`adminui.event_${event.event.replaceAll('.', '_')}`)}</p><p className="mt-1 text-xs text-stone-600">{t('adminui.by_account', { id: event.actor_id ?? '—' })}{event.subject_user_id ? ` · ${t('adminui.subject_account', { id: event.subject_user_id })}` : ''}</p>{event.event === 'plan.assigned' && details.after && <p className="mt-1 text-xs">{t('adminui.plan_change', { before: planName(details.before?.plan_id), after: planName(details.after.plan_id) })}</p>}{event.event === 'shop.status' && <p className="mt-1 text-xs">{t(`adminui.${details.before}`)} → {t(`adminui.${details.after}`)}</p>}{event.event === 'staff.updated' && details.after && <p className="mt-1 text-xs">{t(`adminui.role_${details.after.role}`)} · {t(details.after.is_active ? 'adminui.enabled' : 'adminui.disabled')}</p>}<time className="text-xs text-stone-500">{stamp(event.created_at)}</time></li>; })}</ol></section></div></details></AccountLayout>;
}
