import { Chip } from './ui';
import Switch from './Switch';
import { useTranslation } from '../hooks/useTranslation';

export const SWITCHES = ['sell', 'past_sales', 'products', 'stock', 'correct', 'refunds', 'check_money', 'expenses', 'reports'];
const USUALLY_OWNER = ['correct', 'refunds'];

/** The four jobs, each with one line saying what it is for. */
export function Jobs({ jobs, value, onChange }) {
    const { t } = useTranslation();

    return <fieldset className="space-y-2"><legend className="text-lg font-extrabold">{t('staff.what_job')}</legend>
        {jobs.map(job => <button key={job} type="button" data-job={job} aria-pressed={value === job} onClick={() => onChange(job)}
            className={'block w-full rounded-2xl p-3 text-left ' + (value === job ? 'bg-ink text-white' : 'bg-soft text-ink')}>
            <span className="block text-lg font-bold">{t('adminui.role_' + job)}</span><span className="block text-sm">{t('staff.job_' + job)}</span></button>)}
    </fieldset>;
}

/** One switch for each thing a person can do, with one plain line under it. "Partly" stays as it is unless touched. */
export default function Rights({ job, states, start, onChange }) {
    const { t } = useTranslation();

    return <div className="space-y-2">
        <div className="flex items-center justify-between gap-2"><p className="text-sm text-muted">{t('staff.started_from', { job: t('adminui.role_' + job) })}</p>
            <Chip pressed={false} onClick={() => onChange(start)}>{t('staff.reset')}</Chip></div>
        <ul className="divide-y divide-line">{SWITCHES.map(name => <li key={name} data-switch={name} data-state={states[name]} className="py-1">
            <Switch name={name} label={<span>{t('staff.can_' + name)}{states[name] === 'partly' && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-sm">{t('staff.partly')}</span>}</span>}
                checked={states[name] === 'on'} onChange={on => onChange({ ...states, [name]: on ? 'on' : 'off' })} />
            <p className="pb-2 text-sm text-muted">{t('staff.gives_' + name)}{USUALLY_OWNER.includes(name) && <span className="font-semibold"> {t('staff.normally_you')}</span>}</p>
        </li>)}</ul>
    </div>;
}
