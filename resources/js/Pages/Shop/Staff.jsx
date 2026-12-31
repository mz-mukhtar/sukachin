import { Link } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { SWITCHES } from '../../Components/Rights';
import { buttonClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

/** Everyone in the shop, what their job is, and in a few words what they can do. */
export default function Staff({ staff, capacity, createUrl }) {
    const { t } = useTranslation();
    function summary(person) {
        if (person.role === 'owner') return t('staff.owner_all');
        if (!person.switches) return null;
        const on = SWITCHES.filter(name => person.switches[name] !== 'off')
            .map(name => t('staff.can_' + name) + (person.switches[name] === 'partly' ? ` (${t('staff.partly')})` : ''));

        return on.length ? on.join(', ') : t('staff.nothing');
    }
    function status(person) {
        if (person.invitation && person.invitation !== 'accepted') {
            return t(person.invitation_expired && person.invitation === 'pending' ? 'adminui.expired' : `adminui.${person.invitation}`);
        }

        return person.is_active ? null : t('adminui.disabled');
    }

    return <AccountLayout title="adminui.staff">
        {capacity && <p className="text-sm text-muted">{t('adminui.capacity_text', { used: capacity.used, limit: capacity.limit })}</p>}
        <ul className="my-3 divide-y divide-line">{staff.data.map(person => {
            const row = <span className="flex items-center gap-3 py-3">
                <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-tint text-xl font-extrabold text-brand-dark">{[...person.name][0]}</span>
                <span className="min-w-0 flex-1 wrap-anywhere"><span className="block text-lg font-bold">{person.name}</span>
                    <span className="block font-semibold">{t(`adminui.role_${person.role}`)}{status(person) && <span className="ml-2 rounded-full bg-amber-100 px-2 text-sm">{status(person)}</span>}</span>
                    <span className="block text-sm text-muted">{summary(person)}</span>
                    {person.not_sent && <span data-not-sent className="mt-1 block rounded-lg bg-amber-100 px-2 py-1 text-sm font-semibold">{t('staff.email_not_sent')}</span>}</span>
                {person.url && <span aria-hidden="true" className="text-2xl text-muted">›</span>}</span>;

            return <li key={person.id}>{person.url ? <Link data-person={person.id} href={person.url}>{row}</Link> : row}</li>;
        })}</ul>
        <p className="mb-4 text-sm text-muted">{t('staff.own_account')}</p>
        {createUrl && <Link data-add-person className={buttonClass + ' min-h-15 w-full text-xl'} href={createUrl}>{t('staff.add')}</Link>}
        <nav className="mt-5 flex justify-between text-sm">{staff.prev_page_url && <Link href={staff.prev_page_url}>{t('home.previous')}</Link>}{staff.next_page_url && <Link href={staff.next_page_url}>{t('home.next')}</Link>}</nav>
    </AccountLayout>;
}
