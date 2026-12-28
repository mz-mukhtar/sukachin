import { group } from '../format';
import { useTranslation } from '../hooks/useTranslation';
import { money } from './Retail';

const PARTS = ['opening', 'sales', 'added', 'refunds', 'expenses', 'owner', 'paid_out'];

/** Where the cash went, what should be in the box, and apart from it what came by telebirr and bank. */
export function CashSum({ sum }) {
    const { t } = useTranslation();
    const line = (label, value, className = '') => <p key={label} data-sum={label} className={'flex justify-between gap-3 py-1 ' + className}><span>{t('pay.sum_' + label)}</span><span className="whitespace-nowrap">{money(value)} ETB</span></p>;

    return <div>
        <div className="divide-y divide-line">{PARTS.filter(name => name !== 'paid_out' || sum[name]).map(name => line(name, sum[name]))}{line('expected', sum.expected, 'text-lg font-extrabold')}</div>
        <div className="mt-3 rounded-2xl bg-soft px-3 py-1">{line('telebirr', sum.telebirr)}{line('bank', sum.bank)}</div>
    </div>;
}

/** Says at once whether the counted cash matches. */
export function Difference({ expected, counted }) {
    const { t } = useTranslation();
    const match = /^\s*(\d+)(?:\.(\d{0,2}))?\s*$/.exec(counted.replace(/,/g, ''));
    if (!match) return null;
    const difference = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) - expected;
    const amount = group((Math.abs(difference) / 100).toFixed(2));

    return <p role="status" data-difference className={'rounded-2xl p-3 text-xl font-extrabold ' + (difference ? 'bg-amber-100' : 'bg-tint text-brand-dark')}>
        {t(difference === 0 ? 'pay.matches' : difference < 0 ? 'pay.missing' : 'pay.too_much', { amount })}</p>;
}
