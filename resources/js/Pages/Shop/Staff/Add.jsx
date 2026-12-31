import { Link, useForm } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { Input } from '../../../Components/Catalog';
import { Errors } from '../../../Components/Administration';
import Rights, { Jobs } from '../../../Components/Rights';
import { buttonClass, Card, formEnd, More, quietClass } from '../../../Components/ui';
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

    return <AccountLayout title="staff.add" back={back}>
        <form noValidate onSubmit={submit} className="space-y-5">
            <Errors form={form} />
            <Card className="space-y-5">
                <Input name="name" label="adminui.name" form={form} maxLength={150} autoComplete="off" />
                <Input name="email" label="authui.email" form={form} type="email" maxLength={254} autoComplete="off" hint="staff.email_help" />
            </Card>
            <Jobs jobs={Object.keys(jobs)} value={form.data.role} onChange={role => { form.setData('role', role); setSwitches(null); }} />
            <More title={t('staff.change_rights')} summary={{ 'data-change-rights': true }}>
                <Rights job={form.data.role} states={switches ?? jobs[form.data.role]} start={jobs[form.data.role]} onChange={setSwitches} />
            </More>
            <div className={formEnd}><button data-save disabled={form.processing} className={buttonClass + ' min-h-14 text-lg'}>{t(form.processing ? 'authui.working' : 'catalogui.save')}</button>
                <Link className={quietClass + ' min-h-14'} href={back}>{t('catalogui.cancel')}</Link></div>
        </form>
    </AccountLayout>;
}
