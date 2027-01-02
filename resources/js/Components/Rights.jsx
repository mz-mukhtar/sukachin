import { usePage } from '@inertiajs/react';
import { Badge, Chip, choice, Icon } from './ui';
import Switch from './Switch';
import { useTranslation } from '../hooks/useTranslation';

export const SWITCHES = ['sell', 'past_sales', 'products', 'stock', 'correct', 'refunds', 'check_money', 'expenses', 'reports'];
const USUALLY_OWNER = ['correct', 'refunds'];

/** What there is to switch for a person in this shop: no refunds where the shop takes nothing back. */
export const switchesFor = tools => SWITCHES.filter(name => name !== 'refunds' || tools?.returns !== false);

/** The four jobs, each with one line saying what it is for. */
export function Jobs({ jobs, value, onChange }) {
    const { t } = useTranslation();

    return <fieldset><legend className="mb-2 text-lg font-bold">{t('staff.what_job')}</legend>
        <div className="grid gap-2 sm:grid-cols-2">{jobs.map(job => <button key={job} type="button" data-job={job} aria-pressed={value === job} onClick={() => onChange(job)}
            className={'flex items-start gap-3 rounded-tile p-3.5 text-left ' + choice(value === job)}><span aria-hidden="true" className={'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 ' + (value === job ? 'border-sun bg-sun text-ink' : 'border-edge')}>{value === job && <Icon name="check" size={13} weight={4} />}</span>
            <span><span className="block font-semibold">{t('adminui.role_' + job)}</span><span className={'mt-0.5 block text-sm leading-snug ' + (value === job ? 'text-white/80' : 'text-muted')}>{t('staff.job_' + job)}</span></span></button>)}</div>
    </fieldset>;
}

/** One switch for each thing a person can do, with one plain line under it. "Partly" stays as it is unless touched. */
export default function Rights({ job, states, start, onChange }) {
    const { t } = useTranslation();
    const { tools } = usePage().props;
    const quiet = tools?.cash === false;

    return <div className="space-y-2">
        <div className="flex items-center justify-between gap-2"><p className="text-sm text-muted">{t('staff.started_from', { job: t('adminui.role_' + job) })}</p>
            <Chip pressed={false} onClick={() => onChange(start)}>{t('staff.reset')}</Chip></div>
        <ul className="divide-y divide-line">{switchesFor(tools).map(name => <li key={name} data-switch={name} data-state={states[name]} >
            <Switch name={name} label={<span>{t('staff.can_' + name)}{states[name] === 'partly' && <Badge tone="wait" className="ml-2">{t('staff.partly')}</Badge>}</span>}
                checked={states[name] === 'on'} onChange={on => onChange({ ...states, [name]: on ? 'on' : 'off' })} />
            <p className="-mt-1.5 pr-18 pb-3 text-sm text-muted">{t('staff.gives_' + (name === 'sell' && quiet ? 'sell_quiet' : name))}{USUALLY_OWNER.includes(name) && <span className="font-semibold"> {t('staff.normally_you')}</span>}</p>
        </li>)}</ul>
    </div>;
}
