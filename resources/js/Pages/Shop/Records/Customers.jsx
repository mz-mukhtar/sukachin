import AccountLayout from '../../../Components/AccountLayout';
import { ActionForm, Field, Pager, quietClass } from '../../../Components/Retail';
import { Card, Empty, Icon, inputClass, List, More, Row } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export default function Customers({ records, query, canEdit, canExport }) {
    const { t } = useTranslation();
    const fields = r => <div className="grid gap-4 sm:grid-cols-2"><Field label="adminui.name" name="name" defaultValue={r?.name} required maxLength={120} /><Field label="adminui.phone" name="phone" type="tel" defaultValue={r?.phone} maxLength={40} /></div>;
    const card = r => <Row media={<span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-tint text-lg font-semibold text-brand-dark">{[...r.name][0]}</span>} title={<h2 className="text-base font-semibold tracking-normal">{r.name}</h2>} detail={r.phone} />;

    return <AccountLayout title="retail.customers" actions={canExport && <a className={quietClass} href={'/shop/customers/export?q=' + encodeURIComponent(query)}><Icon name="save" size={19} />{t('retail.export')}</a>}><div className="space-y-4 wrap-anywhere">
        <form className="flex gap-2"><input name="q" type="search" defaultValue={query} aria-label={t('catalogui.search')} placeholder={t('catalogui.search')} className={inputClass} /><button className={quietClass + ' shrink-0'}><Icon name="search" size={19} />{t('directory.find')}</button></form>
        {canEdit && <More title={<span className="flex items-center gap-2.5"><Icon name="plus" size={20} className="text-brand" />{t('retail.add_customer')}</span>}><ActionForm path="/shop/customers" label="catalogui.save" className="border-0! p-0!">{fields()}</ActionForm></More>}
        {records.data.length > 0 && <Card flush className="px-4 sm:px-5"><List>{records.data.map(r => <li key={r.id}>{canEdit ? <More bare title={card(r)} inside="pb-5"><ActionForm path={'/shop/customers/' + r.id} fixed={{ version: r.lock_version }} label="catalogui.save" className="bg-page!">{fields(r)}</ActionForm></More> : card(r)}</li>)}</List></Card>}
        {!records.data.length && <Empty icon="person">{t('catalogui.empty')}</Empty>}<Pager page={records} />
    </div></AccountLayout>;
}
