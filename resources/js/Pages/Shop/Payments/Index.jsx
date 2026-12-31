import { shown } from '../../../dates';
import { Link } from '@inertiajs/react';
import AccountLayout from '../../../Components/AccountLayout';
import { money } from '../../../Components/Retail';
import { Card, List, Row } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export const chip = payment => payment.status === 'problem' ? ['pay.problem', 'bg-red-100 text-red-800']
    : payment.status === 'arrived' ? ['pay.arrived', 'bg-tint text-brand-dark']
        : payment.status === 'closed' ? ['pay.outcome_' + payment.outcome, 'bg-soft text-ink']
            : payment.has_photo ? ['pay.to_check', 'bg-amber-100 text-ink'] : ['pay.no_photo', 'bg-amber-100 text-ink'];

export default function Index({ waiting, done }) {
    const { t } = useTranslation();
    const rows = list => <Card className="py-1"><List>{list.map(payment => <li key={payment.id} data-payment={payment.number}><Link href={'/shop/payments/' + payment.id} className="block">
        <Row title={money(payment.amount_minor) + ' ETB · ' + (payment.method === 'cash' ? t('pay.cash') : t('pay.' + payment.method))}
            detail={<>{shown(payment.time)} · {payment.seller}<span className="block">{payment.items}</span></>}
            end={<span className={'rounded-full px-3 py-1 text-sm ' + chip(payment)[1]}>{t(chip(payment)[0])}</span>} />
    </Link></li>)}</List></Card>;

    return <AccountLayout title="pay.check_title"><div className="space-y-4">
        {waiting.length ? rows(waiting) : <p role="status" className="py-4 text-center text-muted">{t('pay.nothing_to_check')}</p>}
        {done.length > 0 && <><h2 className="text-lg font-extrabold">{t('pay.checked_before')}</h2>{rows(done)}</>}
        <Link data-old-photos className="inline-flex min-h-11 items-center font-semibold underline" href="/shop/payments/old">{t('photos.title')}</Link>
    </div></AccountLayout>;
}
