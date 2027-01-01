import { shown } from '../../dates';
import { Link } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { Card, chipLink, Empty, quietClass, Row } from '../../Components/ui';
import { group } from '../../format';
import { useTranslation } from '../../hooks/useTranslation';

const money = minor => group((Math.abs(minor) / 100).toFixed(2).replace(/\.00$/, ''));
const price = minor => (minor === undefined ? '' : money(minor));

const icons = { delivery: 'truck', sold: 'sell', sale: 'sell', pay: 'shield', stock: 'layers', price: 'tag', product: 'box', box: 'cash', cash: 'cash', refund: 'undo', return: 'undo', expense: 'bill', owner: 'out', staff: 'people', shop: 'store', tax: 'settings', account: 'person' };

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
        className={chipLink(person === id)}>{label}</Link>;
    const older = next && '/shop/activity?' + new URLSearchParams({ ...(person ? { person } : {}), at: next[0], key: next[1] });

    return <AccountLayout title="log.title" intro={t('log.cannot_change')}>
        <nav aria-label={t('log.who')} className="rail mb-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">{chip(null, t('log.everyone'))}{chip(me, t('log.you'))}{people.filter(item => item.id !== me).map(item => chip(item.id, item.name))}</nav>
        {!rows.length && <Empty icon="list">{t('log.nothing')}</Empty>}
        {rows.length > 0 && <Card flush className="px-4 sm:px-5"><ul data-log className="divide-y divide-line">{rows.map(row => {
            const body = <Row icon={icons[row.what.split('_')[0]] ?? 'list'} title={what(t, row)} end={row.amount_minor !== null ? (row.amount_minor < 0 ? '−' : '') + money(row.amount_minor) : null} go={!!row.url}
                detail={<>{row.actor === me ? t('log.you') : row.by}, {shown(row.time)}{extra(t, row) && <span className="block">{extra(t, row)}</span>}</>} />;

            return <li key={row.key} data-what={row.what}>{row.url ? <Link href={row.url} className="-mx-2 block rounded-control px-2 hover:bg-page">{body}</Link> : body}</li>;
        })}</ul></Card>}
        {older && <Link data-older className={quietClass + ' mt-4 w-full'} href={older}>{t('log.older')}</Link>}
    </AccountLayout>;
}
