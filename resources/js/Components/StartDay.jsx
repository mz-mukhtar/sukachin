import { useTranslation } from '../hooks/useTranslation';
import { ActionForm } from './Retail';
import { inputClass } from './ui';

/** The one question that opens the cash box for the day. */
export default function StartDay({ start }) {
    const { t } = useTranslation();

    return <ActionForm path="/shop/sales/drawer/cash.open" label="sell.start" className="bg-white [&>button]:w-full">
        {start.tills.length > 1 && <label className="block text-sm font-medium">{t('sell.choose_box')}
            <select className={inputClass} name="till">{start.tills.map(till => <option key={till.id} value={till.id}>{till.name}</option>)}</select></label>}
        {!start.tills.length && <input type="hidden" name="name" value={t('sell.cash_box')} />}
        <label className="block text-lg font-bold">{t('sell.how_much')}
            <input className={inputClass + ' mt-2 h-18 text-3xl font-extrabold'} name="amount" inputMode="decimal" autoComplete="off" required /></label>
    </ActionForm>;
}
