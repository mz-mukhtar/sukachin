import { stamp } from '../../../dates';
import AccountLayout from '../../../Components/AccountLayout';
import { money, Pager } from '../../../Components/Retail';
import { Card, Etb, Icon, List, tones } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

const labels = { opening: 'float', sale: 'event_sale', refund: 'event_refund', 'cash.in': 'in', 'cash.out': 'out', expense: 'event_expense', 'expense.reversal': 'reversal', owner: 'owner_took', 'owner.reversal': 'owner_back' };
export default function Drawer({ till, expected, counted, variance, entries }) {
    const { t } = useTranslation();
    const figure = (label, value, look = '') => <div><p className="text-[0.9375rem] text-muted">{t(label)}</p><p className={'text-3xl leading-tight ' + look}><Etb>{value}</Etb></p></div>;

    return <AccountLayout title="retail.drawer_entries" back="/shop/sales/cash" wide><div className="grid items-start gap-4 wrap-anywhere lg:grid-cols-[22rem_minmax(0,1fr)] xl:gap-8">
        <Card className="lg:sticky lg:top-24"><h2 className="text-xl font-bold">{till}</h2><div className="mt-3 flex flex-wrap gap-x-10 gap-y-3 lg:flex-col">
            {figure('retail.expected', money(expected))}{counted != null && figure('retail.counted', money(counted))}{counted != null && figure('retail.variance', (variance > 0 ? '+' : '') + money(variance), variance ? 'text-berbere' : '')}</div></Card>
        <div className="min-w-0 space-y-4"><Card flush className="px-4 sm:px-5"><List>{entries.data.map(e => <li key={e.id}><article className="flex items-center gap-3 py-3">
            <span className={'grid size-10 shrink-0 place-items-center rounded-tile ' + (e.amount_minor < 0 ? tones.bad : tones.good)}><Icon name={e.amount_minor < 0 ? 'out' : 'into'} size={20} /></span>
            <div className="min-w-0 flex-1"><h3 className="font-semibold tracking-normal">{t('retail.' + labels[e.kind])}</h3><p className="text-sm text-muted">{e.actor}, {stamp(e.posted_at)}</p>{e.reason && <p className="text-sm">{e.reason}</p>}</div>
            <Etb className="text-xl">{money(e.amount_minor)}</Etb></article></li>)}</List></Card><Pager page={entries} /></div>
    </div></AccountLayout>;
}
