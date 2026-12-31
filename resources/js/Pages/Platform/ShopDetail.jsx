import { stamp } from '../../dates';
import { Link } from '@inertiajs/react';
import AccountLayout, { Field, Submit } from '../../Components/AccountLayout';
import { Badge, buttonClass, Cloth, dangerClass, Icon, linkClass, More, Notice, Pairs, quietClass } from '../../Components/ui';
import { Errors, Password, PlanReadiness, PlanFields, InvitationActions, useAdminForm } from '../../Components/Administration';
import ShopPayments from '../../Components/ShopPayments';
import { useTranslation } from '../../hooks/useTranslation';

/** An owner who lost their email. The box must be ticked: this address is how the account is recovered. */
function ChangeEmail({ owner, url }) {
    const { t } = useTranslation();
    const form = useAdminForm({ owner_id: owner.id, email: '', identity_checked: false });
    const submit = event => { event.preventDefault(); form.post(url, { preserveScroll: true, onSuccess: () => form.setData({ owner_id: owner.id, email: '', identity_checked: false, current_password: '' }), onFinish: () => form.reset('current_password') }); };

    return <More title={t('msg.change_email')} summary={{ 'data-change-email': true }}>
        <form onSubmit={submit} className="space-y-4">
            <Errors form={form} />
            <p className="text-[0.9375rem] text-muted wrap-anywhere">{owner.name}, {owner.email}</p>
            <Field name="email" label="msg.new_email" type="email" required value={form.data.email} error={form.errors.email} onChange={event => form.setData('email', event.target.value)} />
            <label className="flex gap-3 font-medium"><input type="checkbox" name="identity_checked" checked={form.data.identity_checked} onChange={event => form.setData('identity_checked', event.target.checked)} />{t('msg.checked_who')}</label>
            <Password form={form} />
            <Submit processing={form.processing} label="msg.change_email" />
        </form>
    </More>;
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

    const told = (event, details) => event.event === 'plan.assigned' && details.after ? t('adminui.plan_change', { before: planName(details.before?.plan_id), after: planName(details.after.plan_id) })
        : event.event === 'shop.status' ? t(`adminui.${details.before}`) + ' → ' + t(`adminui.${details.after}`)
            : event.event === 'staff.updated' && details.after ? t(`adminui.role_${details.after.role}`) + ', ' + t(details.after.is_active ? 'adminui.enabled' : 'adminui.disabled') : null;

    return <AccountLayout title="adminui.shop_details" back="/platform/shops" wide>
        <div className="mb-5 flex items-center gap-4"><span className="block size-16 shrink-0 overflow-hidden rounded-panel"><Cloth name={shop.name} /></span><h2 className="min-w-0 text-2xl leading-tight font-bold wrap-anywhere lg:text-3xl">{shop.name}</h2></div>
        {notSent && <Notice role="alert" data-not-sent className="mb-5"><p className="font-semibold">{t('adminui.link_not_sent')}</p>{invitation.can_resend && <InvitationActions url={actions.invitation} canResend canCancel={false} />}</Notice>}
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-8">
            <div className="space-y-4"><ShopPayments billing={billing} plans={plans} planId={shop.plan_id} ownerPhone={billing.phone} />
                <Link className={quietClass + ' w-full'} href={actions.write}><Icon name="message" size={19} />{t('msg.write_shop')}</Link></div>
            <div className="space-y-4">
                {owners.length > 0 && <ChangeEmail owner={owners[0]} url={actions.ownerEmail} />}
                <More title={t('adminui.more_about_shop')} inside="space-y-7 border-t border-line pt-5 pb-5">
                    <section><h3 className="text-lg font-bold">{t('adminui.readiness')}</h3>
                        <Pairs className="mt-1 text-[0.9375rem]" rows={[
                            [t('adminui.plan'), readiness.expired ? t('adminui.expired_plan') : readiness.plan ? shop.assigned_plan : t('adminui.plan_required')],
                            [t('adminui.invitation'), t('adminui.' + inviteState)],
                            [t('adminui.owner'), t(readiness.owner ? 'adminui.owner_verified' : 'adminui.awaiting_owner')],
                            [t('adminui.shop_status'), t('adminui.' + shop.status)],
                            shop.legacy_plan && [t('work.legacy'), shop.assigned_plan]]} />
                        {(!ready || shop.status !== 'active') && <a href={!readiness.plan ? '#assignment' : !readiness.owner ? '#owner' : '#access'} className={linkClass}>{t(blocker ?? 'adminui.ready_activate')}</a>}
                    </section>
                    <section id="owner"><h3 className="text-lg font-bold">{t('adminui.owner')}</h3>
                        {owners.map(owner => <div key={owner.email} className="mt-2 text-[0.9375rem] wrap-anywhere"><p className="font-semibold">{owner.name}</p><p className="text-muted">{owner.email}{owner.phone && ', ' + owner.phone}</p>
                            <p className="mt-1.5 flex flex-wrap gap-1.5"><Badge tone={owner.active ? 'good' : 'bad'}>{t(owner.active ? 'adminui.enabled' : 'adminui.disabled')}</Badge><Badge tone={owner.verified ? 'good' : 'wait'}>{t(owner.verified ? 'adminui.verified' : 'adminui.unverified')}</Badge></p></div>)}
                        {invitation?.status === 'pending' && <p className="mt-2 text-[0.9375rem]">{t('adminui.delivery')}: {t('adminui.' + (invitation.delivery ?? 'no_attempt'))}</p>}
                        {(invitation?.can_resend || invitation?.can_cancel) && <More bare title={t('adminui.invitation')}><InvitationActions url={actions.invitation} canResend={invitation.can_resend} canCancel={invitation.can_cancel} /></More>}
                    </section>
                    <section id="access"><h3 className="text-lg font-bold">{t('adminui.shop_status')}</h3>
                        <p className="mt-1 text-[0.9375rem] text-muted">{t(shop.status === 'active' ? 'adminui.suspension_effect' : 'adminui.activation_effect')}</p>
                        <More bare title={t('adminui.shop_status')}><form className="space-y-4" onSubmit={e => {
                            e.preventDefault();
                            const value = e.nativeEvent.submitter.value;
                            status.transform(data => ({ ...data, status: value }));
                            status.post(actions.status, { onFinish: () => status.reset('current_password') });
                        }}><Errors form={status} /><Password form={status} />
                            <div className="flex flex-wrap gap-2.5">
                                {shop.status !== 'active' && <button name="status" value="active" disabled={status.processing || !ready} className={buttonClass}>{t('adminui.activate')}</button>}
                                {shop.status !== 'suspended' && <button name="status" value="suspended" disabled={status.processing} className={dangerClass}>{t('adminui.suspend')}</button>}
                            </div>
                        </form></More>
                    </section>
                    <section id="assignment"><h3 className="text-lg font-bold">{t('adminui.plan')}</h3>
                        <PlanReadiness plans={plans} /><More bare title={t('adminui.assign_plan')}><form className="space-y-4" onSubmit={e => { e.preventDefault(); plan.post(actions.plan, { onFinish: () => plan.reset('current_password') }); }}>
                            <Errors form={plan} /><PlanFields form={plan} plans={plans} /><Password form={plan} /><Submit processing={plan.processing} label="adminui.assign_plan" />
                        </form></More>
                    </section>
                    <section><h3 className="mb-1 text-lg font-bold">{t('adminui.history')}</h3><ol className="divide-y divide-line">{events.map((event, i) => { const line = told(event, eventDetails(event)); return <li key={i} className="py-3 text-[0.9375rem]"><p className="font-semibold">{t(`adminui.event_${event.event.replaceAll('.', '_')}`)}</p>{line && <p>{line}</p>}
                        <p className="text-sm text-muted">{t('adminui.by_account', { id: event.actor_id ?? '—' })}{event.subject_user_id ? `, ${t('adminui.subject_account', { id: event.subject_user_id })}` : ''}</p><time className="text-sm text-muted">{stamp(event.created_at)}</time></li>; })}</ol></section>
                </More>
            </div>
        </div>
    </AccountLayout>;
}
