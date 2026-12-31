import { group } from '../../../format';
import { trimQuantity } from '../../../quantity';
import { stamp } from '../../../dates';
import AccountLayout from '../../../Components/AccountLayout';
import { Pagination, Empty } from '../../../Components/Catalog';
import { InventoryLinks, InventoryTable } from '../../../Components/Inventory';
import { Card, List } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export default function Movements({ movements, costs, links }) {
    const { t } = useTranslation();
    const amount = quantity => group(trimQuantity(String(quantity)));
    const look = quantity => 'num text-xl whitespace-nowrap ' + (String(quantity).startsWith('-') ? 'text-berbere' : 'text-brand');

    return <AccountLayout title="inventory.movements" wide><InventoryLinks links={links} />{!movements.data.length ? <Empty icon="swap" /> : <>
        <Card flush className="px-4 md:hidden"><List>{movements.data.map(row => <li key={row.id} className="flex items-center gap-3 py-3"><span className="min-w-0 flex-1 wrap-anywhere"><span className="block font-semibold">{row.product}</span><span className="block text-sm text-muted">{t(`inventory.${row.reason}`)}, {stamp(row.posted_at)}</span></span>
            <span className={look(row.quantity)}>{amount(row.quantity)} <span className="etb">{t(`unit.${row.unit}`)}</span></span></li>)}</List></Card>
        <InventoryTable className="hidden md:block" headings={['catalogui.name', 'inventory.quantity', 'inventory.reason', 'inventory.available_at', ...(costs ? ['inventory.purchase', 'inventory.transport', 'inventory.labor'] : [])]}>{movements.data.map(row => <tr key={row.id}><td className="font-semibold">{row.product}</td><td className={look(row.quantity)}>{amount(row.quantity)} <span className="etb">{t(`unit.${row.unit}`)}</span></td><td>{t(`inventory.${row.reason}`)}</td><td className="whitespace-nowrap text-muted">{stamp(row.posted_at)}</td>{costs && ['purchase', 'transport', 'labor'].map(key => <td key={key} className="text-muted tabular-nums">{row[key]}</td>)}</tr>)}</InventoryTable></>}<Pagination links={movements.links} /></AccountLayout>;
}
