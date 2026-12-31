import { Link } from '@inertiajs/react';
import AccountLayout from '../../../Components/AccountLayout';
import { Card, Icon, More, Notice, Panel, quietClass } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';
import { day, monthName } from '../../../dates';

export default function Old({ total, months, canCopy }) {
    const { t } = useTranslation();

    return <AccountLayout title="photos.title" back="/shop/payments">
        <div className="space-y-5">
            <Card className="space-y-3">
                <p className="text-3xl font-bold">{t(total === 1 ? 'photos.count_one' : 'photos.count', { n: total })}</p>
                <p className="text-muted">{t('photos.safe')}</p>
                <Notice as="p">{t('photos.cannot_delete')}</Notice>
            </Card>
            {months.length > 0 && <section><h2 className="mb-3 text-xl font-bold">{t('photos.archive')}</h2>
                <div className="space-y-3">{months.map(row => <More key={row.month} data-month={row.month} title={<span className="flex justify-between gap-3"><span>{monthName(row.month)}</span><span className="num text-lg">{row.count}</span></span>}>
                    <ul className="divide-y divide-line border-t border-line">{row.sales.map((sale, index) => <li key={index}><Link className="flex min-h-12 items-center justify-between font-medium hover:text-brand" href={sale.url}>{day(sale.at)}<Icon name="next" size={18} className="text-muted" /></Link></li>)}</ul>
                    {canCopy && <a data-copies className={quietClass + ' mt-3 w-full'} href={row.copies} download><Icon name="save" size={19} />{t('photos.save_copies')}</a>}
                </More>)}</div></section>}
            <Panel title={t('photos.how')}>
                <dl className="space-y-4">{['first', 'after', 'later'].map(step => <div key={step}><dt className="font-semibold">{t('photos.' + step)}</dt><dd className="text-muted">{t('photos.' + step + '_text')}</dd></div>)}</dl></Panel>
        </div>
    </AccountLayout>;
}
