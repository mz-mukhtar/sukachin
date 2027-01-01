import { shown } from '../../../dates';
import { group, unitName } from '../../../format';
import { Link } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { ActionForm, Field, Pager, inputClass, money } from '../../../Components/Retail';
import { Badge, buttonClass, Card, chipLink, choice, dangerClass, Etb, Icon, linkClass, List, More, Notice, Pairs, Row } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export default function Returns({history,sale,reference,record,drawers,mode}) {
    const {t}=useTranslation();
    const Editor=record?'details':'section';
    const paid = sale?.paid_by === 'cash';
    const blank = line => ({ line, quantity: '', disposition: 'pending', allocation: '', destination: 'original' });
    // One row for every product on the receipt. A row with no quantity is not coming back and is not sent.
    const [rows, setRows] = useState(() => (sale?.lines ?? []).flatMap(line => {
        const saved = (record?.data.items ?? []).filter(row => row.line == line.id);

        return (saved.length ? saved : [blank(line.id)]).map(row => ({ ...row, line: line.id }));
    }));
    const [reason, setReason] = useState(record?.data.reason ?? '');
    const update = (i, key, value) => setRows(all => all.map((row, n) => n === i ? { ...row, [key]: value } : row));
    const items = rows.filter(row => !['', '0'].includes(String(row.quantity).trim()));
    const open=result=>location.assign('/shop/returns?return='+result.id+(result.replay?'&replayed=1':''));
    const word = 'block min-w-0 text-[0.9375rem] font-semibold [&>select]:mt-1.5 [&>select]:font-normal';
    const pick = (label, value, onChange, options) => <label className={word}>{t(label)}<select className={inputClass} value={value} onChange={event => onChange(event.target.value)}>{options}</select></label>;
    const states = { posted: 'good', approved: 'info', requested: 'wait', inspection: 'wait' };
    const stepper = 'grid size-12 shrink-0 place-items-center rounded-control bg-white text-2xl font-semibold shadow-card hover:bg-soft disabled:opacity-40';

    function line(sold) {
        const own = rows.map((row, i) => ({ row, i })).filter(({ row }) => row.line == sold.id);
        const left = sold.remaining_milli / 1000, pieces = sold.unit_snapshot === 'pcs';

        return <fieldset key={sold.id} data-return-line className="min-w-0 space-y-4 rounded-tile bg-page p-4">
            <legend className="sr-only">{sold.description}</legend>
            <p><span className="block text-lg leading-snug font-bold wrap-anywhere">{sold.description}</span><span className="text-[0.9375rem] text-muted">{left > 0 ? <>{t('retail.returnable')}: <strong className="text-ink">{group(left)} {unitName(t, sold.unit_snapshot)}</strong></> : t('retail.all_back')}</span></p>
            {left > 0 && own.map(({ row, i }, place) => { const now = Number(row.quantity) || 0, coming = !['', '0'].includes(String(row.quantity).trim());
                const set = value => update(i, 'quantity', value <= 0 ? '' : String(Math.min(value, left)));

                return <div key={i} className={'space-y-3 ' + (place ? 'border-t border-line pt-4' : '')}>
                    <div className="flex flex-wrap items-center gap-2">
                        {pieces && <button type="button" className={stepper} aria-label={t('keep.less')} disabled={now <= 0} onClick={() => set(now - 1)}>−</button>}
                        <input inputMode="decimal" aria-label={t('retail.came_back') + ': ' + sold.description} placeholder="0" className={inputClass + ' num w-24! text-center text-2xl'} value={row.quantity} onChange={event => update(i, 'quantity', event.target.value)} />
                        {pieces && <button type="button" data-plus className={stepper} aria-label={t('keep.more')} disabled={now >= left} onClick={() => set(now + 1)}>+</button>}
                        <button type="button" className="min-h-12 rounded-control px-3 font-semibold whitespace-nowrap text-brand hover:bg-soft" onClick={() => set(left)}>{t('retail.all_of_it')}</button>
                    </div>
                    {coming && <>
                        <div role="radiogroup" aria-label={t('retail.disposition')} className="grid gap-2 sm:grid-cols-3">{['resellable', 'nonresellable', 'pending'].map(k => <label key={k} className={choice(row.disposition === k) + ' flex min-h-12 cursor-pointer items-center justify-center rounded-control px-3 py-2 text-center font-semibold has-focus-visible:outline-3 has-focus-visible:outline-brand'}>
                            <input type="radio" className="sr-only" name={'condition-' + i} value={k} checked={row.disposition === k} onChange={() => update(i, 'disposition', k)} />{t('retail.is_' + k)}</label>)}</div>
                        <More bare title={<span className="text-[0.9375rem] text-muted">{t('retail.more_options')}</span>} open={row.allocation || row.destination === 'linked' || own.length > 1 ? true : undefined} inside="space-y-3 pb-1">
                            {pick('retail.attribution', row.allocation || '', value => update(i, 'allocation', value), <><option value="">{t('retail.fungible')}</option>{sold.allocations.map(a => <option key={a.id} value={a.id}>#{a.inventory_batch_item_id}</option>)}</>)}
                            {row.disposition === 'resellable' && pick('retail.destination', row.destination || 'original', value => update(i, 'destination', value), ['original', 'linked'].map(k => <option key={k} value={k}>{t('retail.' + k)}</option>))}
                            <button type="button" className={linkClass} onClick={() => setRows([...rows.slice(0, i + 1), blank(sold.id), ...rows.slice(i + 1)])}><Icon name="plus" size={18} />{t('retail.split')}</button>
                        </More>
                    </>}
                    {own.length > 1 && <button type="button" className={dangerClass} onClick={() => setRows(rows.filter((_, n) => n !== i))}>{t('catalogui.remove')}</button>}
                </div>; })}
        </fieldset>;
    }

    const form = sale && <ActionForm path={'/shop/returns/' + (record ? 'edit/' + record.id : 'request/' + sale.id)} fixed={{ items, version: record?.version }} label="retail.save_request" after={open} ready={items.length > 0} className="[&>button:last-child]:min-h-14 [&>button:last-child]:w-full [&>button:last-child]:text-lg">
        <h3 className="text-xl font-bold">{t('retail.what_came_back')}</h3>
        {sale.lines.map(line)}
        {items.length > 0 && <>
            <div className="space-y-2">
                <label className={word}>{t('retail.why')}<input name="reason" className={inputClass + ' mt-1.5 font-normal'} required maxLength={300} value={reason} onChange={event => setReason(event.target.value)} /></label>
                <div className="flex flex-wrap gap-2">{['changed_mind', 'wrong_item', 'faulty'].map(k => <button key={k} type="button" aria-pressed={reason === t('retail.why_' + k)} className={chipLink(reason === t('retail.why_' + k))} onClick={() => setReason(t('retail.why_' + k))}>{t('retail.why_' + k)}</button>)}</div>
            </div>
            <Field label="retail.evidence" name="evidence" defaultValue={record?.data.evidence} required maxLength={400} />
            {paid && <label className={word}>{t('retail.funding_drawer')}<select name="session" className={inputClass} defaultValue={record ? record.data.session || '' : drawers.length === 1 ? drawers[0].id : ''}><option value="">{t('retail.zero_drawer')}</option>{drawers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
        </>}
    </ActionForm>;

    return <AccountLayout title="retail.returns" back={sale ? '/shop/returns' : undefined} wide><div className="min-w-0 wrap-anywhere">
        {record?.status === 'posted' && new URLSearchParams(location.search).has('replayed') && <Notice as="p" role="status" className="mb-5">{t('retail.refund_replayed')}</Notice>}
        {!sale && <div className="grid items-start gap-5 lg:grid-cols-[24rem_minmax(0,1fr)] xl:gap-8">
            <div className="space-y-4">
                <Card><form action="/shop/returns" className="grid items-end gap-3"><Field label="retail.reference" name="reference" defaultValue={reference || ''} required /><button className={buttonClass + ' min-h-12'}><Icon name="search" size={19} />{t('retail.find_sale')}</button></form></Card>
                {reference && <Notice as="p" role="status">{t('retail.no_sale')}</Notice>}
            </div>
            <div className="min-w-0 space-y-5">
                {history.data.length > 0 ? past() : <Card><h2 className="text-lg font-bold">{t('buy.how')}</h2>
                    <ol className="mt-4 space-y-4">{['find', 'choose', 'money'].map((key, index) => <li key={key} className="flex items-center gap-4"><span aria-hidden="true" className="num grid size-9 shrink-0 place-items-center rounded-full bg-soft text-lg">{index + 1}</span><span>{t('retail.how_' + key)}</span></li>)}</ol></Card>}
            </div>
        </div>}
        {sale && <section className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] xl:gap-8">
            <Card className="lg:sticky lg:top-24 lg:order-2"><h2 className="text-[0.9375rem] font-normal text-muted">{t('retail.receipt')} {sale.reference}</h2><p data-sale-summary className="mt-1 text-lg font-semibold"><span className="num block text-3xl">{money(sale.total_minor)} <span className="etb">ETB</span></span>{shown(sale.sold_at)}</p>
                <p data-paid-by={sale.paid_by} className="mt-2">{t('sell.paid_with')}: {t('pay.' + sale.paid_by)}. {!paid && t('pay.refund_same_way')}</p>
                <p className="mt-1 text-[0.9375rem] text-muted">{t('retail.mode_' + mode)}</p>
                {sale.waiting && <Notice as="p" role="alert" className="mt-3 font-semibold">{t('retail.not_arrived')}</Notice>}</Card>
            <div className="min-w-0 space-y-5">
            {record && <Card><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-xl font-bold">{t('retail.return_' + record.status)}</h3><Etb className="text-3xl">{money(record.refund)}</Etb></div>
                <Pairs className="mt-3 text-[0.9375rem]" rows={[
                    [t('retail.requester'), record.requester], record.approver && [t('retail.approver'), record.approver], [t('retail.tax'), money(record.tax) + ' ETB'],
                    sale.paid_by === 'cash' && [t('retail.funding_drawer'), record.refund === 0 ? t('retail.zero_drawer') : record.funding ? record.funding.name + (record.funding.closed_at ? ' (' + t('retail.closed') + ')' : '') : t('retail.funding')],
                    ...record.data.items.map(row => [sale.lines.find(l => l.id == row.line)?.description, row.quantity + ', ' + t('retail.' + row.disposition)]),
                    [t('retail.reason'), record.data.reason], [t('retail.evidence'), record.data.evidence]]} />
                <div className="mt-4 space-y-3 empty:hidden">{['approve', 'post'].map(action => record[action] && <ActionForm key={action} path={'/shop/returns/' + action + '/' + record.id} fixed={{ version: record.version }} label={'retail.' + action + '_return'} after={open} className="border-0! p-0! [&>button]:min-h-14 [&>button]:w-full [&>button]:text-lg" />)}</div></Card>}
            {!sale.waiting && (!record || record.edit) && <Editor {...(record ? { open: record.status === 'inspection' } : {})}>{record && <summary className="flex min-h-12 items-center gap-2 font-semibold text-brand"><Icon name="edit" size={18} />{t('retail.edit_request')}</summary>}{form}</Editor>}
            </div>
        </section>}
        {sale && history.data.length > 0 && <div className="mt-8 space-y-5">{past()}</div>}
    </div></AccountLayout>;

    function past() {
        return <>
            {history.data.length > 0 && <Card flush className="px-4 sm:px-5"><List>{history.data.map(r => <li key={r.id}><Link className="-mx-2 flex items-center gap-3 rounded-control px-2 hover:bg-page" href={'/shop/returns?return=' + r.id}><span className="flex-1 whitespace-nowrap"><Row icon="undo" title={'#' + r.id} /></span><Badge tone={states[r.status] ?? 'plain'}>{t('retail.return_' + r.status)}</Badge><Etb className="text-lg">{money(r.refund_minor)}</Etb></Link></li>)}</List></Card>}
            <Pager page={history} />
        </>;
    }
}
