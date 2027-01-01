import { group, unitName } from '../../../format';
import { Link } from '@inertiajs/react';
import AccountLayout from '../../../Components/AccountLayout';
import { Search, Pagination, Empty } from '../../../Components/Catalog';
import { InventoryLinks, InventoryTable } from '../../../Components/Inventory';
import { Badge, buttonClass, Card, Etb, Icon, List } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';
import { trimQuantity } from '../../../quantity';

/** Whole money for reading down a column; the exact figure stays on the product's own page. */
const whole = value => group((Math.round(Number(value) * 100) / 100).toFixed(2));

export default function Inventory({ products, filters, indexUrl, links, costs }) {
    const { t } = useTranslation();
    const marks = product => <>{product.low_stock && <Badge tone="bad">{t('inventory.low_stock')}</Badge>}{product.legacy_pending && <Badge tone="wait">{t('inventory.legacy_pending')}</Badge>}</>;
    const amount = value => group(trimQuantity(String(value)));

    return <AccountLayout title="inventory.title" wide actions={links.receive && <Link className={buttonClass} data-add-stock href="/shop/products?add=stock"><Icon name="plus" size={20} />{t('product.add_stock')}</Link>}>
        <InventoryLinks links={links} /><Search url={indexUrl} filters={filters} />
        {!products.data.length ? <Empty icon="layers" /> : <>
            <Card flush className="px-4 md:hidden"><List>{products.data.map(product => <li key={product.id}><Link href={product.url} className="flex min-h-16 items-center gap-3 py-3">
                <span className="min-w-0 flex-1"><span className="block leading-snug font-semibold break-words">{product.name}</span>{amount(product.on_hand) !== amount(product.available) && <span className="mt-0.5 block text-sm text-muted">{t('inventory.on_hand')} {amount(product.on_hand)} {unitName(t, product.unit)}</span>}<span className="mt-1 flex flex-wrap gap-1 empty:hidden">{marks(product)}</span></span>
                <span className="text-right"><strong className={'num block text-3xl leading-none ' + (product.low_stock ? 'text-berbere' : '')}>{amount(product.available)}</strong><span className="text-sm text-muted">{unitName(t, product.unit)}</span></span><Icon name="next" size={18} className="text-muted" /></Link></li>)}</List></Card>
            <InventoryTable className="hidden md:block" headings={['catalogui.name', 'inventory.on_hand', 'inventory.available', ...(costs ? ['inventory.value'] : [])]}>
                {products.data.map(product => <tr key={product.id}><td><Link href={product.url} className="font-semibold hover:text-brand hover:underline">{product.name}</Link><span className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted">{product.sku}{marks(product)}</span></td>
                    <td className="whitespace-nowrap text-muted">{amount(product.on_hand)} {unitName(t, product.unit)}</td><td className="whitespace-nowrap"><strong className={'num text-xl ' + (product.low_stock ? 'text-berbere' : '')}>{amount(product.available)}</strong> <span className="text-sm text-muted">{unitName(t, product.unit)}</span></td>{costs && <td className="whitespace-nowrap" title={product.value + ' ETB'}><Etb>{whole(product.value)}</Etb></td>}</tr>)}
            </InventoryTable></>}<Pagination links={products.links} />
    </AccountLayout>;
}
