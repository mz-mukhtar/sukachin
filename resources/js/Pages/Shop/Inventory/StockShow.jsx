import { Link } from '@inertiajs/react';
import AccountLayout from '../../../Components/AccountLayout';
import { Pagination, buttonClass, quietClass } from '../../../Components/Catalog';
import { InventoryTable, LegacyNotice } from '../../../Components/Inventory';
import { stamp } from '../../../dates';
import { group } from '../../../format';
import { trimQuantity } from '../../../quantity';
import { Badge, Card, Icon, List, Pairs } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export default function StockShow({ product, balance, batches, costs, movementUrl, correctUrl }) {
    const { t } = useTranslation();
    const when = time => (time ? stamp(time) : '—');
    // One figure says it all unless something is held back from sale.
    const figures = Number(balance.quarantined) > 0 || balance.legacy_pending ? ['available', 'on_hand', 'quarantined'] : ['available'];
    const aside = batches.data.some(batch => batch.status !== 'saleable');

    return <AccountLayout title="inventory.stock" back="/shop/inventory" wide actions={<>{movementUrl && <Link href={movementUrl} className={quietClass}><Icon name="swap" size={19} />{t('inventory.movements')}</Link>}{correctUrl && <Link href={correctUrl} className={buttonClass}><Icon name="clipboard" size={19} />{t('retail.correct_stock')}</Link>}</>}>
        <Card><h2 className="text-2xl font-bold wrap-anywhere">{product.name}</h2><p className="text-[0.9375rem] text-muted">{product.sku}, {t(`catalogui.${product.unit}`)}</p>
            <dl className="mt-5 grid grid-cols-3 gap-4">{figures.map((key, index) => <div key={key} className="flex flex-col-reverse justify-end"><dt className="text-[0.9375rem] leading-snug text-muted">{t(`inventory.${key}`)}</dt><dd className={'num leading-none ' + (index ? 'pt-2 pb-1 text-3xl text-muted sm:text-4xl' : 'pb-1 text-5xl sm:text-6xl')}>{group(trimQuantity(String(balance[key])))}</dd></div>)}</dl></Card>
        {balance.legacy_pending && <LegacyNotice />}
        <Card flush className="mt-5 px-4 md:hidden"><List>{batches.data.map(batch => <li key={batch.id} className="py-3.5"><p className="flex items-center justify-between gap-3"><span className="font-semibold">{batch.batch_code}</span><span className="num text-2xl">{batch.remaining ?? '—'}</span></p>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">{aside && <Badge tone={batch.status === 'saleable' ? 'good' : 'plain'}>{t(`inventory.${batch.status}`)}</Badge>}{when(batch.available_at)}</p>
            {costs && <Pairs className="mt-1 text-sm" rows={['purchase', 'transport', 'labor'].map(key => [t('inventory.' + key), batch[key] ?? '—'])} />}</li>)}</List></Card>
        <InventoryTable className="mt-5 hidden md:block" headings={['inventory.batch', ...(aside ? ['inventory.status'] : []), 'inventory.remaining', 'inventory.available_at', ...(costs ? ['inventory.purchase', 'inventory.transport', 'inventory.labor'] : [])]}>{batches.data.map(batch => <tr key={batch.id}><td className="font-semibold">{batch.batch_code}</td>{aside && <td><Badge tone={batch.status === 'saleable' ? 'good' : 'plain'}>{t(`inventory.${batch.status}`)}</Badge></td>}<td className="num text-lg">{batch.remaining ?? '—'}</td><td className="whitespace-nowrap text-muted">{when(batch.available_at)}</td>{costs && ['purchase', 'transport', 'labor'].map(key => <td key={key} className="text-muted tabular-nums">{batch[key] ?? '—'}</td>)}</tr>)}</InventoryTable>
        <Pagination links={batches.links} /></AccountLayout>;
}
