import { Link } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { money } from '../../Components/Retail';
import StartDay from '../../Components/StartDay';
import { Card, List, Row, quietClass, sellClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { useWaiting } from '../../offlineQueue';

export default function Shift({ kept, toCheck, open, start, canClose, canSell, expired, history, name, shop, opening, soldToday, receipts }) {
    const { t } = useTranslation();
    const waiting = useWaiting();

    return <AccountLayout title="work.shift" bare>
        <header className="bg-brand px-4 py-5 text-white lg:rounded-t-2xl"><h1 className="text-[26px] font-extrabold wrap-anywhere">{t('sell.hello', { name })}</h1><p>{shop}</p></header>
        <div className="space-y-4 p-4">
            {expired && <p role="status">{t('owner.read_only')}</p>}
            {!open && (start?.can ? <StartDay start={start} /> : <Card><p>{t('work.no_till')}</p></Card>)}
            {open && <Card className="space-y-3">
                {soldToday !== null && <div><p className="text-muted">{t('sell.sold_today')}</p><strong className="block text-4xl font-extrabold">{money(soldToday)} ETB</strong></div>}
                <p className="text-muted">{t('sell.started_with', { amount: money(opening) })}</p>
                {canSell && <Link href="/shop/sales" className={sellClass + ' w-full'}>{t('sell.button')}</Link>}
                {canClose && (waiting.length ? <p className="font-bold">{t('pay.send_before_close')}</p> : <Link href="/shop/sales/cash#my-drawer" className={quietClass + ' w-full'}>{t('sell.finish')}</Link>)}
            </Card>}
            <Card className="py-1"><List>
                {canSell && <li><Link href="/shop/kept" className="block"><Row title={t('keep.title')} end={kept || ''} /></Link></li>}
                {toCheck !== null && <li><Link href="/shop/payments" className="block"><Row title={t('pay.check_title')} end={toCheck} /></Link></li>}
                {history && <li><Link href="/shop/sales/history" className="block"><Row title={t('sell.my_sales')} /></Link></li>}
                <li><Link href="/account" className="block"><Row title={t('authui.account')} /></Link></li>
            </List></Card>
            {history && <section><h2 className="mb-1 font-extrabold">{t('sell.recent')}</h2>
                {receipts.length ? <Card className="py-1"><List>{receipts.map(sale => <li key={sale.id}><Link href={'/shop/sales/' + sale.id} className="block"><Row title={sale.number} end={money(sale.total_minor) + ' ETB'} /></Link></li>)}</List></Card>
                    : <p className="text-muted">{t('work.no_receipts')}</p>}</section>}
        </div>
    </AccountLayout>;
}
