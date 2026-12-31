import { useState } from 'react';
import AccountLayout, { Field } from '../../../Components/AccountLayout';
import { Errors, InvitationActions, Password, useAdminForm } from '../../../Components/Administration';
import Rights, { Jobs } from '../../../Components/Rights';
import Switch from '../../../Components/Switch';
import { bigClass, buttonClass, Card, Notice, quietClass } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

/** "What can they do": the job, the switches, the account. Every change here asks for the owner's password. */
export default function Access({ person, editable, states, jobs, back, openBox, cashUrl }) {
    const { t } = useTranslation();
    const form = useAdminForm({ name: person.name, phone: person.phone ?? '', email: person.email, role: person.role, is_active: person.is_active });
    const [switches, setSwitches] = useState(states);
    const invited = person.invitation && person.invitation !== 'accepted';
    function changeJob(role) {
        form.setData('role', role);
        setSwitches(role === person.role ? states : jobs[role]);
    }
    function submit(event) {
        event.preventDefault();
        if (form.processing) return;
        form.transform(data => (editable && !invited ? { ...data, switches } : data));
        form.patch(person.updateUrl, { preserveScroll: true, onFinish: () => form.reset('current_password') });
    }

    return <AccountLayout title="staff.what_can" titleValues={{ name: person.name }} back={back}>
        {invited ? <Card className="space-y-4"><p className="text-lg font-semibold">{t('staff.not_set_up')}</p>
            {person.not_sent && <Notice role="alert" data-not-sent><span className="block font-semibold">{t('staff.email_not_sent')}</span>{t('staff.send_again')}</Notice>}
            {person.invitation === 'pending' ? <form onSubmit={submit} className="space-y-4"><Errors form={form} />
                <Field name="email" label="authui.email" type="email" required value={form.data.email} onChange={event => form.setData('email', event.target.value)} />
                {form.data.email !== person.email && <><Password form={form} /><button data-correct-email disabled={form.processing} className={quietClass + ' w-full'}>{t('staff.send_to_new')}</button></>}</form>
                : <p className="wrap-anywhere text-muted">{person.email}</p>}
            <InvitationActions url={person.invitationUrl} /></Card>
            : <form onSubmit={submit} className="space-y-5">
                <Errors form={form} />
                <Card className="space-y-5">
                    <Field name="name" label="adminui.name" required value={form.data.name} onChange={event => form.setData('name', event.target.value)} />
                    <div className="grid gap-5 sm:grid-cols-2"><Field name="email" label="authui.email" type="email" required disabled={!editable} value={form.data.email} onChange={event => form.setData('email', event.target.value)} />
                        <Field name="phone" label="adminui.phone" type="tel" value={form.data.phone} onChange={event => form.setData('phone', event.target.value)} /></div>
                    {form.data.email !== person.email && <Notice as="p">{t('staff.new_email_code')}</Notice>}
                </Card>
                {editable ? <>
                    <Jobs jobs={Object.keys(jobs)} value={form.data.role} onChange={changeJob} />
                    <Card><Rights job={form.data.role} states={switches} start={jobs[form.data.role]} onChange={setSwitches} /></Card>
                    <Card className="py-2!">{openBox && <Notice as="p" role="status" className="my-2">{t('staff.box_open', { box: openBox })} <a className="font-semibold underline" href={cashUrl}>{t('staff.count_it')}</a></Notice>}
                        <Switch name="stopped" label={t('staff.stop_account')} checked={!form.data.is_active} disabled={Boolean(openBox) && person.is_active} onChange={stopped => form.setData('is_active', !stopped)} /></Card>
                </> : <Notice as="p" tone="info">{t(person.role === 'owner' ? 'staff.owner_all' : 'staff.cannot_change_self')}</Notice>}
                <Card className="space-y-4"><Password form={form} />
                    <button data-save disabled={form.processing} className={buttonClass + bigClass}>{t(form.processing ? 'authui.working' : 'adminui.save')}</button></Card>
            </form>}
    </AccountLayout>;
}
