import MoneyRecovery from '../../../Components/MoneyRecovery';
import { Link, router } from '@inertiajs/react';
import { useState, useRef, useEffect } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import ReceiptLookup from '../../../Components/ReceiptLookup';
import { ActionForm, Field, Pager, send, money, buttonClass, quietClass, inputClass } from '../../../Components/Retail';
import { useTranslation } from '../../../hooks/useTranslation';

/** Adds 1 to a typed quantity using whole thousandths, so kilograms stay exact. */
function addOne(quantity) {
    const match = /^(\d*)(?:\.(\d{0,3}))?$/.exec(quantity.trim());
    if (!match) return quantity;
    const milli = Number(match[1] || 0) * 1000 + Number((match[2] || '').padEnd(3, '0')) + 1000;
    const fraction = String(milli % 1000).padStart(3, '0').replace(/0+$/, '');

    return Math.floor(milli / 1000) + (fraction && '.' + fraction);
}

function Checkout({ session, scopeKey, canOverride, canCustomers }) {
    const { t } = useTranslation();
    const storage = 'retail-cart:' + scopeKey + ':' + session;
    const [draft,setDraft] = useState(() => {
        try { return JSON.parse(sessionStorage.getItem(storage)) || { rows: [], tender: '' }; }
        catch { return { rows: [], tender: '' }; }
    });
    const [quote,setQuote] = useState(null), [busy,setBusy] = useState(false), [error,setError] = useState('');
    const [belowCost,setBelowCost] = useState(null);
    const running = useRef(false), alert = useRef(null);
    useEffect(() => { sessionStorage.setItem(storage, JSON.stringify(draft)); }, [draft,storage]);
    useEffect(() => { if (quote) document.querySelector('[name=tender]')?.focus(); }, [quote]);
    function change(rows) { setDraft({ ...draft, rows }); setQuote(null); setBelowCost(null); setError(''); }
    function update(id, changes) { change(draft.rows.map(row => row.id === id ? {...row,...changes,below:false} : row)); }
    function select(item) {
        if (!item) return;
        // Built from the latest draft: a second scan can arrive before the first one has been drawn.
        setDraft(previous => ({ ...previous, rows: previous.rows.some(row => row.id === item.id)
            ? previous.rows.map(row => row.id === item.id ? { ...row, quantity: addOne(row.quantity), below: false } : row)
            : [...previous.rows, { ...item, quantity: '1' }] }));
        setQuote(null); setBelowCost(null); setError('');
    }
    async function act(post, rows = draft.rows) {
        if (running.current) return;
        running.current = true; setBusy(true); setError('');
        const cart = { session, customer_id:draft.customer?.id || null, lines:rows.map(row => ({product_id:row.id, unit:row.unit,quantity:row.quantity,override:row.override || null,reason:row.reason || '',below_cost:!!row.below})) };
        try {
            if (!post) {
                const result = await send('/shop/sales/quote',cart);
                setBelowCost(result.below_cost ? result : null); setQuote(result.below_cost ? null : result);
                return;
            }
            const payload=draft.pending || {...cart,tender:draft.tender,token:quote.token,operation_key:crypto.randomUUID()};
            const pending={...draft,pending:payload,reviewedTotal:quote?.total || draft.reviewedTotal};
            sessionStorage.setItem(storage, JSON.stringify(pending)); setDraft(pending);
            const result=await send('/shop/sales/checkout',payload);
            sessionStorage.removeItem(storage);
            window.location.assign(result.receipt + (result.replay ? '?replayed=1' : ''));
        } catch (e) {
            if (e.status && e.status < 500 && e.message !== 'inventory.key_conflict') {
                setDraft(prev => ({...prev,pending:null})); setQuote(null);
            }
            setError(e.status ? e.message : 'retail.uncertain'); requestAnimationFrame(()=>alert.current?.focus());
        } finally { running.current=false; setBusy(false); }
    }
    return <section className="space-y-4">
        {!!draft.rows.length && <div id="checkout-summary" className="sticky top-0 z-10 flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-800 bg-white px-3 py-2 shadow-sm">
            {quote || draft.pending ? <strong>{t('retail.due')} · {quote?.total || draft.reviewedTotal} ETB</strong> : <button type="button" disabled={busy} className={quietClass} onClick={()=>act(false)}>{t('retail.quote')}</button>}
            {quote && !draft.pending && <a className="underline" href="#cash-tender">{t('retail.tender')}</a>}
        </div>}
        <fieldset disabled={busy || !!draft.pending} className="space-y-4">
            <ReceiptLookup scanner endpoint={window.location.origin+'/shop/sales/lookup'} name="product_id" label="catalogui.products" selected={null} value="" onSelect={select} />
            {draft.rows.map(row => <article key={row.id} className="space-y-2 rounded-xl border p-3">
                <h3 className="font-semibold">{row.name} · {money(row.selling_price_minor)} ETB / {row.unit}</h3>
                <Field label="inventory.quantity" aria-label={t('inventory.quantity')+' '+row.unit} inputMode="decimal" value={row.quantity} onChange={e=>update(row.id,{quantity:e.target.value})} />
                {canOverride && <details><summary className="py-2">{t('retail.override')}</summary>
                    <Field label="catalogui.selling_price" inputMode="decimal" value={row.override || ''} onChange={e=>update(row.id,{override:e.target.value})} />
                    <Field label="retail.reason" value={row.reason || ''} onChange={e=>update(row.id,{reason:e.target.value})} />
                </details>}
                <button className={quietClass} onClick={()=>change(draft.rows.filter(r=>r.id!==row.id))}>{t('catalogui.remove')}</button>
            </article>)}
            {canCustomers && <details><summary className="py-3">{t('retail.customer_optional')} · {draft.customer?.name || t('retail.guest')}</summary>
                <ReceiptLookup endpoint={location.origin+'/shop/customers/lookup'} name="customer_id" label="retail.customer" selected={draft.customer} value={draft.customer?.id || ''} onSelect={customer=>{setDraft({...draft,customer});setQuote(null)}}/>
            </details>}
        </fieldset>
        {quote && <section className="checkout-quote"><h2 className="text-xl font-semibold">{t('retail.due')} · {quote.total} ETB</h2>
            {quote.lines.map((row,i)=><p key={i}>{row.name} · {row.quantity} {row.unit} × {row.price} = {row.total}</p>)}
            <p>{t('retail.tax')} · {quote.tax} ETB</p><Field label="retail.tender" name="tender" id="cash-tender" className={inputClass+' scroll-mt-20'} inputMode="decimal" disabled={busy || !!draft.pending} value={draft.tender} onChange={e=>setDraft({...draft,tender:e.target.value})} /></section>}
        {belowCost && <section role="alert" className="space-y-2 rounded-xl border-2 border-amber-700 bg-amber-50 p-3">
            <h2 className="text-lg font-semibold">{t('retail.below_title')}</h2>
            {belowCost.below_cost.map(line => <div key={line.product_id}><p className="font-semibold">{line.name} · {line.quantity} {t('catalogui.'+line.unit)}</p>
                <p className="text-lg">{t(belowCost.tax_mode === 'off' ? 'retail.below_sell' : 'retail.below_sell_before_tax')} · {line.sell} ETB</p>
                <p className="text-lg">{t('retail.below_paid')} · {line.paid} ETB</p></div>)}
            <button type="button" disabled={busy} className={buttonClass} onClick={()=>{
                const rows = draft.rows.map(row => belowCost.below_cost.some(line => line.product_id === row.id) ? {...row,below:true} : row);
                setDraft({...draft,rows}); setBelowCost(null); act(false, rows);
            }}>{t('retail.sell_anyway')}</button>
        </section>}
        {error && <p ref={alert} role="alert" tabIndex={-1}>{t(error)}</p>}
        {(quote || draft.pending) && <button disabled={busy} className={buttonClass} onClick={()=>act(true)}>{t(draft.pending ? 'retail.retry' : 'retail.complete')}</button>}
    </section>;
}

export default function Index(props) {
    const { t } = useTranslation();
    const { tills, session, drawers, sales } = props;
    const path='/shop/sales/drawer/';
    return <AccountLayout title="retail.sales" wide><MoneyRecovery key={props.scopeKey} scope={props.scopeKey} area="drawer"><div className="space-y-5">
        <p role="status">{t(props.expired ? 'retail.expired' : !props.canSell ? 'retail.history' : session ? 'retail.opened' : 'retail.closed')}</p>
        {!props.canInventory && !props.expired && <p>{t('retail.plan_stock')}</p>}
        {props.canManage && <details open={!tills.length && !session}><summary className="py-3">{t('retail.configure')}</summary>
            <ActionForm path={path+'till.create'} label="retail.configure"><Field label="retail.till" name="name" required maxLength={80}/></ActionForm></details>}
        {props.canOpen && !session && !!tills.length && <ActionForm path={path+'cash.open'} label="retail.open"><label>{t('retail.till')}<select className={inputClass} name="till">{tills.map(till=><option key={till.id} value={till.id}>{till.name}</option>)}</select></label><Field label="retail.float" name="amount" inputMode="decimal" required /></ActionForm>}
        {session && props.canSell && <Checkout key={session} {...props} />}
        {drawers?.data.map(s=><details key={s.id} id={s.id===session ? "my-drawer" : undefined} open={s.id===session && location.hash==="#my-drawer" ? true : undefined}><summary className="py-3 font-semibold">{s.till_name} · {t(s.closed_at?'retail.closed':'retail.opened')} · {t('retail.expected')} · {s.balance} ETB</summary>
            <Link className={quietClass} href={path+s.id}>{t('retail.drawer_entries')}</Link>
            {!s.closed_at && props.canMove && ['cash.in','cash.out'].map(kind=><ActionForm recoverable key={kind} path={path+kind} fixed={{session:s.id}} label={kind==='cash.in'?'retail.in':'retail.out'}><Field label="retail.amount" name="amount" required inputMode="decimal" /><Field label="retail.reason" name="reason" required /></ActionForm>)}
            {!s.closed_at && props.canClose && <ActionForm path={path+'cash.close'} fixed={{session:s.id}} label="retail.close"><Field label="retail.counted" name="amount" required inputMode="decimal"/></ActionForm>}
            {s.closed_at && <p>{t('retail.counted')} · {money(s.counted_minor)} ETB · {t('retail.variance')} · {s.variance_minor > 0 && '+'}{money(s.variance_minor)} ETB</p>}
            {s.closed_at && !s.reviewed_at && props.canReview && <ActionForm path={path+'cash.review'} label="retail.review" fixed={{session:s.id}} />}
        </details>)}<Pager page={drawers}/>
        {sales && <section><h2 className="font-semibold">{t('retail.history')}</h2>{sales.data.map(s=><p key={s.id}><Link className={quietClass} href={'/shop/sales/'+s.id}>{s.reference_no} · {money(s.total_minor)} ETB</Link></p>)}<Pager page={sales}/></section>}
    </div></MoneyRecovery></AccountLayout>;
}
