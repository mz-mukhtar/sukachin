import { useTranslation } from '../hooks/useTranslation';
import { sendWaiting, useWaiting } from '../offlineQueue';
import { money } from '../offlineQuote';

export const clock = iso => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Addis_Ababa' });

export const day = iso => new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Africa/Addis_Ababa' });

/** Shows how many sales are still only on this phone, and since when. */
export default function WaitingSales() {
    const { t } = useTranslation();
    const sales = useWaiting();
    if (!sales.length) return null;
    const error = sales.find(sale => sale.error)?.error;

    return <section role="status" data-waiting={sales.length} className="m-2 space-y-2 rounded-2xl border-2 border-amber-600 bg-amber-100 p-3 text-ink">
        <p className="text-lg font-extrabold">{t(sales.length === 1 ? 'pay.waiting_one' : 'pay.waiting_many', { n: sales.length })}</p>
        <p>{t('pay.waiting_since', { time: clock(sales[0].savedAt) })}</p>
        <ul className="text-sm">{sales.slice(0, 5).map(sale => <li key={sale.key} data-waiting-sale={sale.payload.reference}>{sale.payload.reference} · {money(sale.totalMinor)} ETB · {clock(sale.savedAt)}</li>)}</ul>
        {error && <p className="font-bold text-red-800">{t(error)}{error === 'pay.sign_in_to_send' && <> <a className="underline" href="/login">{t('pay.sign_in')}</a></>}</p>}
        <button type="button" data-send-now className="min-h-11 rounded-xl bg-white px-4 font-bold" onClick={sendWaiting}>{t('pay.send_now')}</button>
    </section>;
}
