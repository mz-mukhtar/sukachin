import { stamp } from '../../dates';
import { Link } from '@inertiajs/react';
import AccountLayout from '../../Components/AccountLayout';
import { Pager } from '../../Components/Retail';
import { Card, Empty, Row } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

export default function Activity({ events }) {
    const { t } = useTranslation();

    return <AccountLayout title="work.activity">{events.data.length > 0 && <Card flush className="px-4 sm:px-5"><ol className="divide-y divide-line">{events.data.map(e =>
        <li key={e.id}><Link className="-mx-2 block rounded-control px-2 hover:bg-page" href={'/platform/shops/' + e.shop_id}><Row icon="store" title={e.shop} detail={t('adminui.event_' + e.event.replaceAll('.', '_')) + ', ' + stamp(e.created_at)} go /></Link></li>)}</ol></Card>}
        {!events.data.length && <Empty icon="list">{t('adminui.empty')}</Empty>}<Pager page={events} /></AccountLayout>;
}
