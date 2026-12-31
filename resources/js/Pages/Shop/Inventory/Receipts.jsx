import { Link } from '@inertiajs/react';
import AccountLayout from '../../../Components/AccountLayout';
import { buttonClass, Pagination, Empty } from '../../../Components/Catalog';
import { statusTone } from '../../../Components/Inventory';
import { Badge, Card, Icon, List, Row } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export default function Receipts({ receipts, createUrl }) {
    const { t } = useTranslation();
    const create = createUrl && <Link href={createUrl} className={buttonClass}><Icon name="into" size={20} />{t('inventory.receive')}</Link>;

    return <AccountLayout title="inventory.receipts" back="/shop/inventory" actions={create}>
        {!receipts.data.length ? <Empty icon="truck" /> : <Card flush className="px-4 sm:px-5"><List>{receipts.data.map(receipt => <li key={receipt.id}><Link href={receipt.url} className="-mx-2 flex items-center gap-2 rounded-control px-2 hover:bg-page">
            <span className="min-w-0 flex-1"><Row icon="truck" title={receipt.supplier || t('inventory.receipt') + ' #' + receipt.id} detail={<>{'#' + receipt.id + (receipt.reference ? ', ' + receipt.reference : '')}<span className="mt-1 block"><Badge tone={statusTone(receipt.status)}>{t(`inventory.${receipt.status}`)}</Badge></span></>} /></span><Icon name="next" size={18} className="text-muted" /></Link></li>)}</List></Card>}
        <Pagination links={receipts.links} /></AccountLayout>;
}
