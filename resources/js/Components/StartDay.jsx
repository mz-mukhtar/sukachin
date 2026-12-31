import { useTranslation } from '../hooks/useTranslation';
import { ActionForm } from './Retail';
import { inputClass } from './ui';

/** The one question that opens the cash box for the day. */
export default function StartDay({ start }) {
    const { t } = useTranslation();

    return <ActionForm path="/shop/sales/drawer/cash.open" label="sell.start" className="sm:p-7 [&>button]:min-h-14 [&>button]:w-full [&>button]:bg-sun [&>button]:text-lg [&>button]:font-bold [&>button]:text-ink [&>button]:hover:bg-sun-dark">
        {start.tills.length > 1 && <label className="block text-[0.9375rem] font-semibold">{t('sell.choose_box')}
            <select className={inputClass + ' mt-1.5 font-normal'} name="till">{start.tills.map(till => <option key={till.id} value={till.id}>{till.name}</option>)}</select></label>}
        {!start.tills.length && <input type="hidden" name="name" value={t('sell.cash_box')} />}
        <label className="block text-xl font-semibold">{t('sell.how_much')}
            <span className="relative mt-3 block"><input className={inputClass + ' num h-20 pr-20 text-5xl'} name="amount" inputMode="decimal" autoComplete="off" required /><span aria-hidden="true" className="absolute inset-y-0 right-4 flex items-center text-lg text-muted">ETB</span></span></label>
    </ActionForm>;
}
