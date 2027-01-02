import { shown } from '../../../dates';
import { group, unitName } from '../../../format';
import { Link, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { ActionForm, Field, Pager, inputClass, money, send } from '../../../Components/Retail';
import { Badge, buttonClass, Card, chipLink, choice, dangerClass, Etb, Icon, linkClass, List, Notice, Pairs, Row } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export default function Returns({history,sale,reference,record,drawers,mode,atOnce}) {
    const {t}=useTranslation();
    const Editor=record?'details':'section';
    const paid = sale?.paid_by === 'cash';
    const counting = usePage().props.tools?.cash !== false;
    // Where the shop takes nothing back, this screen is only for the owner to put a wrong sale right.
    const takesBack = usePage().props.tools?.returns !== false;
    const title = takesBack ? 'retail.returns' : 'retail.fix_sale';
    const blank = line => ({ line, quantity: '', disposition: '' });
    // One row for every product on the receipt. A row with no quantity is not coming back and is not sent.
    const [rows, setRows] = useState(() => (sale?.lines ?? []).flatMap(line => {
        const saved = (record?.data.items ?? []).filter(row => row.line == line.id);

        return (saved.length ? saved : [blank(line.id)]).map(row => ({ line: line.id, quantity: row.quantity, disposition: row.disposition }));
    }));
    const [reason, setReason] = useState(record?.data.reason ?? '');
    const update = (i, key, value) => setRows(all => all.map((row, n) => n === i ? { ...row, [key]: value } : row));
    const items = rows.filter(row => !['', '0'].includes(String(row.quantity).trim()));
    const looked = items.every(row => row.disposition);
    const later = items.some(row => row.disposition === 'pending');
    const needsNote = items.some(row => row.disposition && row.disposition !== 'resellable');
    const direct = atOnce && !record && !later;
    const [due, setDue] = useState(null), [problem, setProblem] = useState('');
    const asked = direct && looked && items.length ? JSON.stringify(items) : '';
    useEffect(() => {
        setDue(null); setProblem('');
        if (!asked) return;
        let current = true;
        const timer = setTimeout(() => send('/shop/returns/quote/' + sale.id, { items: JSON.parse(asked) })
            .then(result => current && setDue(result.refund), error => current && setProblem(error.status ? error.message : 'retail.uncertain')), 250);
        return () => { current = false; clearTimeout(timer); };
    }, [asked]);
    const open=result=>location.assign('/shop/returns?return='+result.id+(result.replay?'&replayed=1':''));
    const word = 'block min-w-0 text-[0.9375rem] font-semibold [&>select]:mt-1.5 [&>select]:font-normal';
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
                        <button type="button" data-split className={linkClass + ' justify-start! text-left'} onClick={() => setRows([...rows.slice(0, i + 1), blank(sold.id), ...rows.slice(i + 1)])}><Icon name="plus" size={18} />{t('retail.split')}</button>
                    </>}
                    {own.length > 1 && <button type="button" className={dangerClass} onClick={() => setRows(rows.filter((_, n) => n !== i))}>{t('catalogui.remove')}</button>}
                </div>; })}
        </fieldset>;
    }

    const form = sale && <ActionForm path={'/shop/returns/' + (record ? 'edit/' + record.id : (direct ? 'refund/' : 'request/') + sale.id)} fixed={{ items, version: record?.version, shown: direct ? due : undefined }}
        label={direct ? 'retail.give_back' : later ? 'retail.save_check' : 'retail.save_request'} values={{ amount: money(due) }} after={open} ready={items.length > 0 && looked && (!direct || due !== null)} className="[&>button:last-child]:min-h-14 [&>button:last-child]:w-full [&>button:last-child]:text-lg">
        <h3 className="text-xl font-bold">{t(takesBack ? 'retail.what_came_back' : 'retail.what_wrong')}</h3>
        {sale.lines.map(line)}
        {items.length > 0 && <>
            <div className="space-y-2">
                <label className={word}>{t(takesBack ? 'retail.why' : 'retail.why_fix')}<input name="reason" className={inputClass + ' mt-1.5 font-normal'} required maxLength={300} value={reason} onChange={event => setReason(event.target.value)} /></label>
                <div className="flex flex-wrap gap-2">{(takesBack ? ['changed_mind', 'wrong_item', 'faulty'] : ['mistake', 'wrong_item']).map(k => <button key={k} type="button" aria-pressed={reason === t('retail.why_' + k)} className={chipLink(reason === t('retail.why_' + k))} onClick={() => setReason(t('retail.why_' + k))}>{t('retail.why_' + k)}</button>)}</div>
            </div>
            {needsNote && <Field label="retail.evidence" name="evidence" defaultValue={record?.data.evidence} required maxLength={400} />}
            {paid && !counting && <input type="hidden" name="session" value={drawers[0]?.id ?? ''} />}
            {paid && counting && <label className={word}>{t('retail.funding_drawer')}<select name="session" className={inputClass} defaultValue={record ? record.data.session || '' : drawers.length === 1 ? drawers[0].id : ''}><option value="">{t('retail.zero_drawer')}</option>{drawers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
        </>}
        {items.length > 0 && !looked && <p data-tap-look className="font-semibold text-muted">{t('retail.tap_look')}</p>}
        {problem && <Notice as="p" tone="bad" role="alert">{t(problem)}</Notice>}
    </ActionForm>;

    return <AccountLayout title={title} back={sale ? (takesBack ? '/shop/returns' : '/shop/sales/' + sale.id) : undefined} wide><div className="min-w-0 wrap-anywhere">
        {record?.status === 'posted' && new URLSearchParams(location.search).has('replayed') && <Notice as="p" role="status" className="mb-5">{t('retail.refund_replayed')}</Notice>}
        {!sale && <div className="grid items-start gap-5 lg:grid-cols-[24rem_minmax(0,1fr)] xl:gap-8">
            <div className="space-y-4">
                <Card><form action="/shop/returns" className="grid items-end gap-3"><Field label="retail.reference" name="reference" defaultValue={reference || ''} required /><button className={buttonClass + ' min-h-12'}><Icon name="search" size={19} />{t('retail.find_sale')}</button></form></Card>
                {reference && <Notice as="p" role="status">{t('retail.no_sale')}</Notice>}
            </div>
            <div className="min-w-0 space-y-5">
                {history.data.length > 0 ? past() : <Card><h2 className="text-lg font-bold">{t('buy.how')}</h2>
                    <ol className="mt-4 space-y-4">{['find', 'choose', atOnce ? 'money_one' : 'money'].map((key, index) => <li key={key} className="flex items-center gap-4"><span aria-hidden="true" className="num grid size-9 shrink-0 place-items-center rounded-full bg-soft text-lg">{index + 1}</span><span>{t('retail.how_' + key)}</span></li>)}</ol></Card>}
            </div>
        </div>}
        {sale && <section className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] xl:gap-8">
            <Card className="lg:sticky lg:top-24 lg:order-2"><h2 className="text-[0.9375rem] font-normal text-muted">{t('retail.receipt')} {sale.reference}</h2><p data-sale-summary className="mt-1 text-lg font-semibold"><span className="num block text-3xl">{money(sale.total_minor)} <span className="etb">ETB</span></span>{shown(sale.sold_at)}</p>
                <p data-paid-by={sale.paid_by} className="mt-2">{t('sell.paid_with')}: {t('pay.' + sale.paid_by)}. {!paid && t('pay.refund_same_way')}</p>
                {mode === 'two' && <p className="mt-1 text-[0.9375rem] text-muted">{t('retail.mode_two')}</p>}
                {sale.waiting && <Notice as="p" role="alert" className="mt-3 font-semibold">{t('retail.not_arrived')}</Notice>}</Card>
            <div className="min-w-0 space-y-5">
            {record && <Card><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-xl font-bold">{t('retail.return_' + record.status)}</h3><Etb className="text-3xl">{money(record.refund)}</Etb></div>
                <Pairs className="mt-3 text-[0.9375rem]" rows={[
                    [t('retail.requester'), record.requester], record.approver && [t('retail.approver'), record.approver], [t('retail.tax'), money(record.tax) + ' ETB'],
                    sale.paid_by === 'cash' && [t('retail.funding_drawer'), record.refund === 0 ? t('retail.zero_drawer') : record.funding ? record.funding.name + (record.funding.closed_at ? ' (' + t('retail.closed') + ')' : '') : t('retail.funding')],
                    ...record.data.items.map(row => [sale.lines.find(l => l.id == row.line)?.description, row.quantity + ', ' + t('retail.' + row.disposition)]),
                    [t('retail.reason'), record.data.reason], record.data.evidence && [t('retail.evidence'), record.data.evidence]]} />
                <div className="mt-4 space-y-3 empty:hidden">{(record.finish ? ['finish'] : ['approve', 'post'].filter(action => record[action])).map(action => <ActionForm key={action} path={'/shop/returns/' + action + '/' + record.id} fixed={{ version: record.version }} label={action === 'finish' ? 'retail.give_back' : 'retail.' + action + '_return'} values={{ amount: money(record.refund) }} after={open} className="border-0! shadow-none! p-0! [&>button]:min-h-14 [&>button]:w-full [&>button]:text-lg" />)}</div></Card>}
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
