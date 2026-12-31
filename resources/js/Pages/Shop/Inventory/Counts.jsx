import { Link, useForm } from '@inertiajs/react';
import AccountLayout from '../../../Components/AccountLayout';
import { buttonClass, Input, Pagination } from '../../../Components/Catalog';
import { InventoryErrors, statusTone } from '../../../Components/Inventory';
import { Badge, Card, Icon, List, Notice, Panel, Row } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export default function Counts({ counts, products, action }) {
    const { t } = useTranslation();
    const form = useForm({ products: [], notes: '' });

    return <AccountLayout title="inventory.counts" back="/shop/inventory" wide><Notice as="p" tone="info" className="mb-5">{t('inventory.count_gate')}</Notice>
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <Card><form onSubmit={event => { event.preventDefault(); form.post(action); }} className="space-y-5"><InventoryErrors errors={form.errors} />
                <fieldset><legend className="mb-3 text-lg font-bold">{t('inventory.count_products')}</legend><div className="grid max-h-96 gap-x-6 overflow-y-auto rounded-tile border border-line px-4 py-1 sm:grid-cols-2">{products.map(product => <label key={product.id} className="flex min-h-12 items-center gap-3 border-b border-line/70"><input type="checkbox" name="products" value={product.id} checked={form.data.products.includes(product.id)} onChange={event => form.setData('products', event.target.checked ? [...form.data.products, product.id] : form.data.products.filter(id => id !== product.id))} /><span className="min-w-0 wrap-anywhere">{product.name}</span></label>)}</div></fieldset>
                <Input name="notes" label="inventory.notes" form={form} maxLength={2000} />
                <button disabled={form.processing || !form.data.products.length} className={buttonClass + ' min-h-13 w-full sm:w-auto'}><Icon name="clipboard" size={20} />{t('inventory.create_count')}{form.data.products.length > 0 && ` (${form.data.products.length})`}</button></form></Card>
            {counts.data.length > 0 && <Panel title={t('inventory.counts')}><List className="-mt-1">{counts.data.map(count => <li key={count.id}><Link href={count.url} className="flex items-center gap-2"><span className="flex-1"><Row icon="clipboard" title={'#' + count.id} /></span><Badge tone={statusTone(count.status)}>{t(`inventory.${count.status}`)}</Badge><Icon name="next" size={18} className="text-muted" /></Link></li>)}</List></Panel>}
        </div><Pagination links={counts.links} /></AccountLayout>;
}
