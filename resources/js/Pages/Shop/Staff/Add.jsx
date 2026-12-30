import { Link, useForm } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { Input } from '../../../Components/Catalog';
import { Errors } from '../../../Components/Administration';
import Rights, { Jobs } from '../../../Components/Rights';
import { buttonClass, quietClass } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

/** A name, an email, a job and Save. What they can do is there for anyone who wants to change it. */
export default function Add({ jobs, action, back }) {
    const { t } = useTranslation();
    const form = useForm({ name: '', email: '', role: 'cashier' });
    // Null until the owner changes a switch; then the job's own switches are left behind.
    const [switches, setSwitches] = useState(null);
    function submit(event) {
        event.preventDefault();
        if (form.processing) return;
        form.transform(data => (switches ? { ...data, switches } : data));
        form.post(action);
    }

    return <AccountLayout title="staff.add">
        <form noValidate onSubmit={submit} className="space-y-4">
            <Errors form={form} />
            <Input name="name" label="adminui.name" form={form} maxLength={150} autoComplete="off" />
            <Input name="email" label="authui.email" form={form} type="email" maxLength={254} autoComplete="off" />
            <p className="-mt-2 text-sm text-muted">{t('staff.email_help')}</p>
            <Jobs jobs={Object.keys(jobs)} value={form.data.role} onChange={role => { form.setData('role', role); setSwitches(null); }} />
            <details className="rounded-[14px] border border-line px-4">
                <summary data-change-rights className="cursor-pointer py-3 font-semibold">{t('staff.change_rights')}</summary>
                <div className="pb-3"><Rights job={form.data.role} states={switches ?? jobs[form.data.role]} start={jobs[form.data.role]} onChange={setSwitches} /></div>
            </details>
            <button data-save disabled={form.processing} className={buttonClass + ' min-h-15 w-full text-xl'}>{t(form.processing ? 'authui.working' : 'catalogui.save')}</button>
            <Link className={quietClass + ' w-full'} href={back}>{t('catalogui.cancel')}</Link>
        </form>
    </AccountLayout>;
}
