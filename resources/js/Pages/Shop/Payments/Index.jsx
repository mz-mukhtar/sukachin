import { shown } from '../../../dates';
import { Link } from '@inertiajs/react';
import AccountLayout from '../../../Components/AccountLayout';
import { money } from '../../../Components/Retail';
import { Badge, Card, Empty, Etb, Icon, linkClass, List } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

/** The word for where a payment stands, and its colour. */
export const chip = payment => payment.status === 'problem' ? ['pay.problem', 'bad']
    : payment.status === 'arrived' ? ['pay.arrived', 'good']
        : payment.status === 'closed' ? ['pay.outcome_' + payment.outcome, 'plain']
            : payment.has_photo ? ['pay.to_check', 'wait'] : ['pay.no_photo', 'wait'];

export default function Index({ waiting, done }) {
    const { t } = useTranslation();
    const icons = { cash: 'cash', telebirr: 'mobile', bank: 'bank' };
    const rows = list => <Card flush className="px-4 sm:px-5"><List>{list.map(payment => <li key={payment.id} data-payment={payment.number}><Link href={'/shop/payments/' + payment.id} className="-mx-2 flex items-center gap-3 rounded-control px-2 py-2.5 hover:bg-page">
        <span className="grid size-11 shrink-0 place-items-center rounded-tile bg-soft text-brand max-sm:hidden"><Icon name={icons[payment.method]} /></span>
        <span className="min-w-0 flex-1 wrap-anywhere"><span className="flex items-center justify-between gap-2"><span className="flex min-w-0 flex-wrap items-baseline gap-x-2"><Etb className="text-2xl leading-none">{money(payment.amount_minor)}</Etb><span className="font-medium">{t('pay.' + payment.method)}</span></span>
            <Badge tone={chip(payment)[1]}>{t(chip(payment)[0])}</Badge></span>
            <span className="mt-0.5 block truncate text-sm text-muted">{shown(payment.time)}, {payment.items}, {payment.seller}</span></span>
        <Icon name="next" size={18} className="text-muted max-sm:hidden" />
    </Link></li>)}</List></Card>;

    // The money that did not arrive needs someone now; the rest only need a look.
    const first = [...waiting].sort((a, b) => (a.status === 'problem' ? 0 : 1) - (b.status === 'problem' ? 0 : 1));

    return <AccountLayout title="pay.check_title"><div className="space-y-5">
        {waiting.length ? rows(first) : <Empty icon="shield" role="status">{t('pay.nothing_to_check')}</Empty>}
        {done.length > 0 && <section><h2 className="mb-3 text-xl font-bold">{t('pay.checked_before')}</h2>{rows(done)}</section>}
        <Link data-old-photos className={linkClass} href="/shop/payments/old"><Icon name="calendar" size={19} />{t('photos.title')}</Link>
    </div></AccountLayout>;
}
