import { Link } from '@inertiajs/react';
import AccountLayout from '../../../Components/AccountLayout';
import { Card, quietClass } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';
import { day, monthName } from '../../../dates';

export default function Old({ total, months, canCopy }) {
    const { t } = useTranslation();

    return <AccountLayout title="photos.title">
        <div className="space-y-4">
            <Card className="space-y-2">
                <p className="text-2xl font-extrabold">{t(total === 1 ? 'photos.count_one' : 'photos.count', { n: total })}</p>
                <p>{t('photos.safe')}</p>
                <p className="rounded-2xl bg-amber-100 p-3">{t('photos.cannot_delete')}</p>
            </Card>
            {months.length > 0 && <><h2 className="font-extrabold">{t('photos.archive')}</h2>
                {months.map(row => <Card key={row.month} data-month={row.month} className="space-y-2">
                    <details><summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 font-bold"><span>{monthName(row.month)}</span><span>{row.count}</span></summary>
                        <ul className="divide-y divide-line">{row.sales.map((sale, index) => <li key={index}><Link className="flex min-h-11 items-center underline" href={sale.url}>{day(sale.at)}</Link></li>)}</ul></details>
                    {canCopy && <a data-copies className={quietClass + ' w-full'} href={row.copies} download>{t('photos.save_copies')}</a>}
                </Card>)}</>}
            <Card><h2 className="font-extrabold">{t('photos.how')}</h2>
                <dl className="mt-1 space-y-2">{['first', 'after', 'later'].map(step => <div key={step}><dt className="font-bold">{t('photos.' + step)}</dt><dd className="text-muted">{t('photos.' + step + '_text')}</dd></div>)}</dl></Card>
            <Link className={quietClass + ' w-full'} href="/shop/payments">{t('pay.check_title')}</Link>
        </div>
    </AccountLayout>;
}
