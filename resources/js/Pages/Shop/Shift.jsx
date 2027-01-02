import { Link } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { money } from '../../Components/Retail';
import StartDay from '../../Components/StartDay';
import { Card, Icon, List, Notice, Panel, Row, sellClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { useWaiting } from '../../offlineQueue';

/** A seller's day: hello, the box, what they sold, and Sell. */
export default function Shift({ kept, toCheck, open, start, canClose, canSell, expired, history, name, shop, opening, soldToday, receipts }) {
    const { t } = useTranslation();
    const waiting = useWaiting();
    const links = [
        canSell && ['/shop/kept', 'hold', t('keep.title'), kept || null],
        toCheck !== null && ['/shop/payments', 'shield', t('pay.check_title'), toCheck],
        history && ['/shop/sales/history', 'clock', t('sell.my_sales')],
        ['/account', 'person', t('authui.account')],
    ].filter(Boolean);

    return <AccountLayout title="work.shift" bare>
        <div className="mx-auto max-w-5xl lg:px-8 lg:py-9">
            <header className="on-dark overflow-hidden deep lg:rounded-3xl">
                <div className="grid gap-6 px-4 pt-6 pb-7 sm:px-8 lg:grid-cols-2 lg:items-end lg:p-10">
                    <div><h1 className="text-3xl leading-tight font-bold wrap-anywhere lg:text-5xl">{t('sell.hello', { name })}</h1><p className="mt-1 text-lg text-white/75">{shop}</p></div>
                    {open && <div className="lg:text-right">{soldToday !== null && <><p className="text-white/75">{t('sell.sold_today')}</p><strong className="num block text-[clamp(2.6rem,14.2vw,3.75rem)] leading-none wrap-anywhere">{money(soldToday)} <span className="etb">ETB</span></strong></>}
                        {opening !== null && <p className="mt-2 text-white/75">{t('sell.started_with', { amount: money(opening) })}</p>}</div>}
                    {open && canSell && <Link href="/shop/sales" className={sellClass + ' lg:col-span-2 lg:justify-self-start lg:px-12'}><Icon name="sell" weight={2.3} />{t('sell.button')}</Link>}
                </div>
            </header>
            <div className="grid items-start gap-4 p-4 sm:px-8 lg:grid-cols-2 lg:gap-5 lg:px-0 lg:pt-5">
                {expired && <Notice as="p" role="status" className="lg:col-span-2">{t('owner.read_only')}</Notice>}
                {!open && (start?.can ? <StartDay start={start} /> : <Card><p>{t('work.no_till')}</p></Card>)}
                <Card flush className="px-4 py-1 sm:px-5"><List>{links.map(([href, icon, title, end]) => <li key={href}><Link href={href} className="block"><Row icon={icon} title={title} end={end} go /></Link></li>)}
                    {open && canClose && (waiting.length ? <li><p className="py-4 font-semibold">{t('pay.send_before_close')}</p></li> : <li><Link href="/shop/sales/cash#my-drawer" className="block"><Row icon="cash" title={t('sell.finish')} go /></Link></li>)}</List></Card>
                {history && <Panel title={t('sell.recent')}>
                    {receipts.length ? <List>{receipts.map(sale => <li key={sale.id}><Link href={'/shop/sales/' + sale.id} className="block"><Row title={sale.number} end={money(sale.total_minor) + ' ETB'} go /></Link></li>)}</List>
                        : <p className="text-muted">{t('work.no_receipts')}</p>}</Panel>}
            </div>
        </div>
    </AccountLayout>;
}
