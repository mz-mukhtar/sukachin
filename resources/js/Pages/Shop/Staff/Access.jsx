import { Link } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout, { Field } from '../../../Components/AccountLayout';
import { Errors, InvitationActions, Password, useAdminForm } from '../../../Components/Administration';
import Rights, { Jobs } from '../../../Components/Rights';
import Switch from '../../../Components/Switch';
import { buttonClass, quietClass } from '../../../Components/ui';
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

    return <AccountLayout title="staff.what_can" titleValues={{ name: person.name }}>
        <div className="space-y-5">
            {invited ? <section className="space-y-3 rounded-2xl bg-soft p-4"><p className="font-semibold">{t('staff.not_set_up')}</p>
                {person.not_sent && <p role="alert" data-not-sent className="rounded-lg bg-amber-100 p-3"><span className="block font-bold">{t('staff.email_not_sent')}</span>{t('staff.send_again')}</p>}
                {person.invitation === 'pending' ? <form onSubmit={submit} className="space-y-3"><Errors form={form} />
                    <Field name="email" label="authui.email" type="email" required value={form.data.email} onChange={event => form.setData('email', event.target.value)} />
                    {form.data.email !== person.email && <><Password form={form} /><button data-correct-email disabled={form.processing} className={quietClass + ' w-full bg-white'}>{t('staff.send_to_new')}</button></>}</form>
                    : <p className="text-sm wrap-anywhere">{person.email}</p>}
                <InvitationActions url={person.invitationUrl} /></section>
                : <form onSubmit={submit} className="space-y-4">
                    <Errors form={form} />
                    <Field name="name" label="adminui.name" required value={form.data.name} onChange={event => form.setData('name', event.target.value)} />
                    <Field name="email" label="authui.email" type="email" required disabled={!editable} value={form.data.email} onChange={event => form.setData('email', event.target.value)} />
                    {form.data.email !== person.email && <p className="text-sm font-semibold">{t('staff.new_email_code')}</p>}
                    <Field name="phone" label="adminui.phone" type="tel" value={form.data.phone} onChange={event => form.setData('phone', event.target.value)} />
                    {editable ? <>
                        <Jobs jobs={Object.keys(jobs)} value={form.data.role} onChange={changeJob} />
                        <Rights job={form.data.role} states={switches} start={jobs[form.data.role]} onChange={setSwitches} />
                        {openBox && <p role="status" className="rounded-2xl bg-amber-100 p-3 font-semibold">{t('staff.box_open', { box: openBox })} <a className="underline" href={cashUrl}>{t('staff.count_it')}</a></p>}
                        <Switch name="stopped" label={t('staff.stop_account')} checked={!form.data.is_active} disabled={Boolean(openBox) && person.is_active} onChange={stopped => form.setData('is_active', !stopped)} />
                    </> : <p className="rounded-2xl bg-soft p-3">{t(person.role === 'owner' ? 'staff.owner_all' : 'staff.cannot_change_self')}</p>}
                    <Password form={form} />
                    <button data-save disabled={form.processing} className={buttonClass + ' min-h-15 w-full text-xl'}>{t(form.processing ? 'authui.working' : 'adminui.save')}</button>
                </form>}
            <Link className={quietClass + ' w-full'} href={back}>{t('adminui.staff')}</Link>
        </div>
    </AccountLayout>;
}
