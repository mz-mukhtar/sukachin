import { Link, usePage } from '@inertiajs/react';
import SettingsShell from '../../Components/SettingsShell';
import { switchesFor } from '../../Components/Rights';
import { Badge, buttonClass, Card, Cloth, Icon, Notice, Pages } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

/** Everyone in the shop, what their job is, and in a few words what they can do. */
export default function Staff({ staff, capacity, createUrl }) {
    const { t } = useTranslation();
    const { tools } = usePage().props;
    function summary(person) {
        if (person.role === 'owner') return t('staff.owner_all');
        if (!person.switches) return null;
        const on = switchesFor(tools).filter(name => person.switches[name] !== 'off')
            .map(name => t('staff.can_' + name) + (person.switches[name] === 'partly' ? ` (${t('staff.partly')})` : ''));

        return on.length ? on.join(', ') : t('staff.nothing');
    }
    function status(person) {
        if (person.invitation && person.invitation !== 'accepted') {
            return t(person.invitation_expired && person.invitation === 'pending' ? 'adminui.expired' : `adminui.${person.invitation}`);
        }

        return person.is_active ? null : t('adminui.disabled');
    }

    return <SettingsShell title="adminui.staff" actions={createUrl && <Link data-add-person className={buttonClass} href={createUrl}><Icon name="plus" size={20} />{t('staff.add')}</Link>}>
        <div className="max-w-2xl"><p className="mb-3 text-muted">{t('staff.own_account')}</p>
        <Card flush className="px-4 sm:px-5"><ul className="divide-y divide-line">{staff.data.map(person => {
            const row = <span className="flex items-start gap-4 py-4">
                <span aria-hidden="true" className="block size-13 shrink-0 overflow-hidden rounded-full"><Cloth name={person.name} /></span>
                <span className="min-w-0 flex-1 wrap-anywhere"><span className="flex flex-wrap items-center gap-x-2.5 gap-y-1"><span className="text-lg leading-snug font-semibold">{person.name}</span><Badge tone={person.role === 'owner' ? 'dark' : 'good'}>{t(`adminui.role_${person.role}`)}</Badge>{status(person) && <Badge tone="wait">{status(person)}</Badge>}</span>
                    <span className="mt-1 line-clamp-2 text-[0.9375rem] text-muted">{summary(person)}</span>
                    {person.not_sent && <Notice as="span" data-not-sent className="mt-2 py-2! font-medium">{t('staff.email_not_sent')}</Notice>}</span>
                {person.url && <Icon name="next" size={20} className="mt-3.5 text-muted" />}</span>;

            return <li key={person.id}>{person.url ? <Link data-person={person.id} href={person.url} className="-mx-2 block rounded-control px-2 hover:bg-page">{row}</Link> : row}</li>;
        })}</ul></Card>
        {capacity && <p className="mt-3 text-[0.9375rem] text-muted">{t('adminui.capacity_text', { used: capacity.used, limit: capacity.limit })}</p>}
        <Pages page={staff} t={t} /></div>
    </SettingsShell>;
}
