import { group, unitName } from '../format';
import { day } from '../dates';
import { useTranslation } from '../hooks/useTranslation';

// Amounts compared in ten-thousandths, so that no half cent appears from nowhere.
const parts = text => (/^\d*\.?\d+$|^\d+\.$/.test(String(text ?? '').trim()) ? Math.round(Number(text) * 10000) : null);
const written = units => group((units / 10000).toFixed(units % 100 ? 4 : 2));

/**
 * Beside a box that asks what one cost: what it cost before, when and from whom, and what it sells for,
 * so that nobody has to guess and a mistyped price is seen before it is saved.
 */
export default function LastPaid({ history = [], sells, value, unit, onUse }) {
    const { t } = useTranslation();
    const [last, ...older] = history;
    const typed = parts(value), paid = last ? parts(last.price) : null, price = parts(sells);
    const change = typed !== null && paid !== null ? typed - paid : 0;
    const when = row => [day(row.date), row.supplier].filter(Boolean).join(', ');

    return <div data-last-paid className="space-y-1.5 rounded-control border border-line bg-white px-3.5 py-3 text-[0.9375rem]">
        {last ? <>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p>{t('inventory.last_paid')} <strong className="num text-xl whitespace-nowrap">{group(last.price)} <span className="etb">ETB</span></strong> <span className="text-muted">/ {unitName(t, unit)}</span></p>
                <button type="button" data-use-last className="min-h-11 rounded-control bg-soft px-3.5 font-semibold text-brand hover:bg-tint" onClick={() => onUse(last.price)}>{t('inventory.use_price')}</button>
            </div>
            <p className="text-sm text-muted">{when(last)}</p>
            {older.map((row, index) => <p key={index} className="flex justify-between gap-3 border-t border-line pt-1.5 text-sm text-muted"><span className="min-w-0 wrap-anywhere">{when(row)}</span><span className="num whitespace-nowrap">{group(row.price)}</span></p>)}
        </> : <p className="text-muted">{t('inventory.first_buy')}</p>}
        {price !== null && <p className="text-muted">{t('inventory.you_sell', { amount: written(price) })}</p>}
        <div aria-live="polite" className="font-semibold empty:hidden">
            {paid !== null && typed !== null && typed >= paid * 2 ? <p className="text-berbere">{t('inventory.one_or_all')}</p>
                : change !== 0 && <p className={change > 0 ? 'text-berbere' : 'text-brand'}>{t(change > 0 ? 'inventory.price_up' : 'inventory.price_down', { amount: written(Math.abs(change)) })}</p>}
            {typed !== null && price !== null && price > 0 && typed >= price && <p className="text-berbere">{t('inventory.not_below', { amount: written(price) })}</p>}
        </div>
    </div>;
}
