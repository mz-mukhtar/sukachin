import { useForm } from '@inertiajs/react';
import AccountLayout from '../../../Components/AccountLayout';
import { buttonClass } from '../../../Components/Catalog';
import { InventoryErrors, statusTone } from '../../../Components/Inventory';
import { Badge, bigClass, Card, inputClass, List, Notice } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

/** The paper list, on the phone: walk along the shelf and type what is there. */
export default function CountShow({ count, submitUrl, reviewUrl }) {
    const { t } = useTranslation();
    const form = useForm({ lock_version: count.lock_version, lines: count.lines.map(line => ({ id: line.id, actual: line.actual })) });
    const review = useForm({ lock_version: count.lock_version });

    return <AccountLayout title="inventory.count" back="/shop/stock-counts">
        <div className="mb-4 flex flex-wrap items-center gap-3"><strong className="num text-2xl">#{count.id}</strong><Badge tone={statusTone(count.status)}>{t(`inventory.${count.status}`)}</Badge>{count.notes && <p className="w-full break-words text-muted">{count.notes}</p>}</div>
        <Notice as="p" tone="info" className="mb-4">{t('inventory.count_gate')}</Notice>
        <InventoryErrors errors={{ ...form.errors, ...review.errors }} />
        <form onSubmit={event => { event.preventDefault(); form.post(submitUrl); }} className="space-y-4"><Card flush className="px-4 sm:px-5"><List>{count.lines.map((line, index) => <li key={line.id} className="flex items-center gap-4 py-3.5">
            <span className="min-w-0 flex-1 wrap-anywhere"><span className="block font-semibold">{line.name}</span><span className="block text-sm text-muted">{t('inventory.expected')} <span className="num text-base text-ink">{line.expected}</span> {t(`catalogui.${line.unit}`)}</span></span>
            {submitUrl ? <input aria-label={`${t('inventory.actual')} ${line.name}`} placeholder={t('inventory.actual')} name={`actual.${line.id}`} className={inputClass + ' num max-w-32 text-center text-2xl placeholder:text-base placeholder:font-normal'} inputMode="decimal" required value={form.data.lines[index].actual} onChange={event => form.setData('lines', form.data.lines.map((entry, i) => i === index ? { ...entry, actual: event.target.value } : entry))} />
                : <span className="text-right"><span className="block text-sm text-muted">{t('inventory.actual')}</span><strong className={'num text-2xl ' + (Number(line.actual) !== Number(line.expected) ? 'text-berbere' : '')}>{line.actual}</strong></span>}</li>)}</List></Card>
            {submitUrl && <button className={buttonClass + bigClass} disabled={form.processing}>{t('inventory.submit_count')}</button>}</form>
        {reviewUrl && <form className="mt-4" onSubmit={event => { event.preventDefault(); review.transform(data => ({ ...data, lock_version: count.lock_version })); review.post(reviewUrl); }}><button className={buttonClass + bigClass} disabled={review.processing}>{t('inventory.review_count')}</button></form>}
    </AccountLayout>;
}
