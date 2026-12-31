import { clock, day } from '../dates';
import { useTranslation } from '../hooks/useTranslation';
import { sendWaiting, useWaiting } from '../offlineQueue';
import { money } from '../offlineQuote';
import { quietClass } from './ui';

export { clock, day };

/** Shows how many sales are still only on this phone, and since when. */
export default function WaitingSales() {
    const { t } = useTranslation();
    const sales = useWaiting();
    if (!sales.length) return null;
    const error = sales.find(sale => sale.error)?.error;

    return <section role="status" data-waiting={sales.length} className="border-b border-sun-dark bg-sun-soft text-ink"><div className="mx-auto max-w-7xl space-y-2 px-4 py-3 sm:px-8">
        <p className="text-lg font-bold">{t(sales.length === 1 ? 'pay.waiting_one' : 'pay.waiting_many', { n: sales.length })}</p>
        <p>{t('pay.waiting_since', { time: clock(sales[0].savedAt) })}</p>
        <ul className="text-[0.9375rem]">{sales.slice(0, 5).map(sale => <li key={sale.key} data-waiting-sale={sale.payload.reference}>{sale.payload.reference}: {money(sale.totalMinor)} ETB, {clock(sale.savedAt)}</li>)}</ul>
        {error && <p className="font-semibold text-berbere">{t(error)}{error === 'pay.sign_in_to_send' && <> <a className="underline" href="/login">{t('pay.sign_in')}</a></>}</p>}
        <button type="button" data-send-now className={quietClass} onClick={sendWaiting}>{t('pay.send_now')}</button>
    </div></section>;
}
