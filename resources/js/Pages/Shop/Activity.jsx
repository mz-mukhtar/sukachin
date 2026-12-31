import { shown } from '../../dates';
import { Link } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { quietClass } from '../../Components/ui';
import { group } from '../../format';
import { useTranslation } from '../../hooks/useTranslation';

const money = minor => group((Math.abs(minor) / 100).toFixed(2).replace(/\.00$/, ''));
const price = minor => (minor === undefined ? '' : money(minor));

/** One line: what was done, in plain words. */
function what(t, row) {
    const detail = row.detail ?? {};
    if (row.what.startsWith('pay_')) return t('pay.event_' + row.what.slice(4)) + ' · ' + t('pay.' + detail.method);
    if (row.what === 'stock_added') return t('log.stock_added', { quantity: detail.quantity, product: detail.product });
    if (row.what === 'stock_corrected') return t('log.stock_corrected', { product: detail.product, from: detail.from, to: detail.to });
    const known = t('log.' + row.what, { name: detail.name ?? '', job: detail.job ? t('adminui.role_' + detail.job) : '' });

    return known === 'log.' + row.what ? t('log.other') : known;
}

function extra(t, row) {
    const detail = row.detail ?? {};
    const parts = [detail.number, detail.box, detail.note, detail.email];
    if (detail.sent) parts.push(t('log.sent', { time: shown(detail.sent) }));
    if (detail.difference) parts.push(t('log.difference', { amount: detail.difference }));
    if (detail.reason) parts.push(t(detail.reason === 'first_stock' ? 'retail.first_stock' : 'retail.reason_' + detail.reason));
    if (detail.old_price_minor !== undefined) parts.push(t('log.price_from_to', { from: price(detail.old_price_minor), to: price(detail.new_price_minor) }));
    if (detail.switches) parts.push(Object.entries(detail.switches).map(([name, state]) => t('staff.can_' + name) + ': ' + t('log.switch_' + state)).join(', '));

    return parts.filter(Boolean).join(' · ');
}

export default function Activity({ rows, next, people, person, me }) {
    const { t } = useTranslation();
    const chip = (id, label) => <Link key={id ?? 'all'} href={id ? '/shop/activity?person=' + id : '/shop/activity'} data-person={id ?? 'all'} aria-current={person === id ? 'true' : undefined}
        className={'flex min-h-11 shrink-0 items-center rounded-full px-4 font-semibold ' + (person === id ? 'bg-ink text-white' : 'bg-soft text-ink')}>{label}</Link>;
    const older = next && '/shop/activity?' + new URLSearchParams({ ...(person ? { person } : {}), at: next[0], key: next[1] });

    return <AccountLayout title="log.title">
        <nav aria-label={t('log.who')} className="flex gap-2 overflow-x-auto pb-2">{chip(null, t('log.everyone'))}{chip(me, t('log.you'))}{people.filter(item => item.id !== me).map(item => chip(item.id, item.name))}</nav>
        {!rows.length && <p className="py-4 text-muted">{t('log.nothing')}</p>}
        <ul data-log className="divide-y divide-line">{rows.map(row => {
            const body = <span className="flex items-start gap-3 py-2">
                <span className="min-w-0 flex-1 wrap-anywhere"><span className="block font-bold">{what(t, row)}</span>
                    <span className="block text-[15px] text-muted">{row.actor === me ? t('log.you') : row.by}, {shown(row.time)}</span>
                    {extra(t, row) && <span className="block text-[15px] text-muted">{extra(t, row)}</span>}</span>
                {row.amount_minor !== null && <strong className="shrink-0 whitespace-nowrap text-lg">{row.amount_minor < 0 ? '−' : ''}{money(row.amount_minor)}</strong>}
            </span>;

            return <li key={row.key} data-what={row.what}>{row.url ? <Link href={row.url}>{body}</Link> : body}</li>;
        })}</ul>
        {older && <Link data-older className={quietClass + ' mt-3 w-full'} href={older}>{t('log.older')}</Link>}
        <p className="mt-4 text-sm text-muted">{t('log.cannot_change')}</p>
    </AccountLayout>;
}
