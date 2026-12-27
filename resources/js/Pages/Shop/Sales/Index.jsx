import { Link } from '@inertiajs/react';
import { useRef, useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { ActionForm, Field, send, buttonClass, inputClass } from '../../../Components/Retail';
import SellCart from '../../../Components/SellCart';
import SellTile from '../../../Components/SellTile';
import { Card, Chip, iconClass, quietClass, sellClass } from '../../../Components/ui';
import useCart from '../../../hooks/useCart';
import useQuote, { cartPayload } from '../../../hooks/useQuote';
import { useTranslation } from '../../../hooks/useTranslation';

const PAGE = 60;

/** The owner's warning with both numbers, and the only way to sell below cost. */
function BelowCost({ quote, cart }) {
    const { t } = useTranslation();

    return <section role="alert" className="space-y-2 rounded-2xl border-3 border-amber-700 bg-amber-50 p-4">
        <h2 className="text-xl font-extrabold">{t('retail.below_title')}</h2>
        {quote.belowCost.map(line => <div key={line.product_id}><p className="text-lg font-bold">{line.name} · {line.quantity} {t('catalogui.' + line.unit)}</p>
            <p className="text-lg">{t(quote.taxMode === 'off' ? 'retail.below_sell' : 'retail.below_sell_before_tax')} · {line.sell} ETB</p>
            <p className="text-lg">{t('retail.below_paid')} · {line.paid} ETB</p></div>)}
        <button type="button" className={buttonClass + ' w-full'} onClick={() => cart.setDraft(previous => ({ ...previous, rows: previous.rows.map(row => quote.belowCost.some(line => line.product_id === row.id) ? { ...row, below: true } : row) }))}>{t('retail.sell_anyway')}</button>
    </section>;
}

function Selling({ session, scopeKey, canOverride, canCustomers, catalog }) {
    const { t } = useTranslation();
    const storage = 'retail-cart:' + scopeKey + ':' + session;
    const cart = useCart(storage);
    const { draft, setDraft } = cart;
    const quote = useQuote(session, draft);
    const [view, setView] = useState(() => draft.pending ? 'pay' : 'sell');
    const [search, setSearch] = useState(''), [category, setCategory] = useState(null), [shown, setShown] = useState(PAGE);
    const [busy, setBusy] = useState(false), [error, setError] = useState('');
    const running = useRef(false), alert = useRef(null);
    const products = new Map(catalog.products.map(product => [product.id, product]));
    const rows = new Map(draft.rows.map(row => [row.id, row]));

    const flags = {};
    for (const line of quote.belowCost) flags[line.product_id] = t('sell.below');
    for (const problem of quote.problems) {
        flags[problem.product_id] = problem.problem === 'retail.price_review' ? t('sell.ask')
            : problem.problem === 'inventory.insufficient_stock' ? t('sell.not_enough', { n: problem.available })
            : t(problem.problem);
    }
    const askOwner = quote.problems.filter(problem => problem.problem === 'retail.price_review');
    // The total on screen must be the price of exactly this cart before money can be taken.
    const ready = quote.current && !quote.error && !quote.problems.length;
    const count = draft.rows.reduce((sum, row) => sum + (row.unit === 'kg' ? 1 : Number(row.quantity) || 0), 0);

    function goToPayment() {
        if (!ready) return;
        setView(quote.belowCost.length ? 'cart' : 'pay');
        window.scrollTo(0, 0);
    }
    function add(product) {
        cart.step(product, 1);
        setError('');
    }
    /** A scanner types a code and Enter; an exact item code or barcode goes straight into the sale. */
    function enter(event) {
        if (event.key !== 'Enter' || !search.trim()) return;
        event.preventDefault();
        const code = search.trim().toUpperCase();
        const match = catalog.products.find(product => [product.sku, product.barcode].some(value => value && value.trim().toUpperCase() === code));
        if (match) { add(match); setSearch(''); }
    }
    async function complete() {
        if (running.current || (!draft.pending && !quote.token)) return;
        running.current = true; setBusy(true); setError('');
        try {
            const payload = draft.pending || { ...cartPayload(session, draft), tender: draft.tender, token: quote.token, operation_key: crypto.randomUUID() };
            const pending = { ...draft, pending: payload, reviewedTotal: quote.total || draft.reviewedTotal };
            sessionStorage.setItem(storage, JSON.stringify(pending)); setDraft(pending);
            const result = await send('/shop/sales/checkout', payload);
            sessionStorage.removeItem(storage);
            window.location.assign(result.receipt + (result.replay ? '?replayed=1' : ''));
        } catch (caught) {
            if (caught.status && caught.status < 500 && caught.message !== 'inventory.key_conflict') {
                setDraft(previous => ({ ...previous, pending: null })); quote.refresh();
            }
            setError(caught.status ? caught.message : 'retail.uncertain'); requestAnimationFrame(() => alert.current?.focus());
        } finally { running.current = false; setBusy(false); }
    }

    const problemMessage = <>
        {quote.error && <div role="alert" className="rounded-xl bg-red-50 p-3 font-bold text-red-800"><p>{t(quote.error)}</p>
            <button type="button" className={quietClass} onClick={quote.refresh}>{t('sell.retry')}</button></div>}
        {error && <p ref={alert} role="alert" tabIndex={-1} className="rounded-xl bg-red-50 p-3 font-bold text-red-800">{t(error)}</p>}
    </>;
    const askPanel = askOwner.length > 0 && <div role="alert" data-ask className="rounded-2xl border-3 border-amber-700 bg-amber-100 p-3 text-ink">
        <p className="text-2xl font-extrabold">{t('sell.ask')}</p>
        {askOwner.map(problem => <p key={problem.product_id} className="text-base font-semibold">{t('sell.ask_detail', { name: problem.name })}</p>)}
    </div>;

    if (view === 'pay' && (draft.rows.length || draft.pending)) {
        return <section className="space-y-4 bg-white p-4 lg:rounded-2xl">
            <div className="flex items-center gap-1"><button type="button" className={iconClass} aria-label={t('sell.back')} disabled={busy || !!draft.pending} onClick={() => setView('sell')}><span aria-hidden="true" className="text-3xl">‹</span></button>
                <h1 className="text-2xl font-extrabold">{t('sell.pay')}</h1></div>
            <strong className="block text-5xl font-extrabold">{draft.pending ? draft.reviewedTotal : quote.total} ETB</strong>
            {quote.tax && <p>{t('retail.tax')} · {quote.tax} ETB</p>}
            <Field label="retail.tender" name="tender" id="cash-tender" className={inputClass} inputMode="decimal" disabled={busy || !!draft.pending} value={draft.tender} onChange={event => setDraft({ ...draft, tender: event.target.value })} />
            {problemMessage}
            <button type="button" disabled={busy || (!draft.pending && !ready)} className={sellClass + ' w-full'} onClick={complete}>{t(draft.pending ? 'retail.retry' : 'retail.complete')}</button>
        </section>;
    }
    if (view === 'cart' && draft.rows.length) {
        return <SellCart products={products} cart={cart} quote={quote} flags={flags} canOverride={canOverride} canCustomers={canCustomers} ready={ready && !quote.belowCost.length} onBack={() => setView('sell')} onSell={goToPayment}>
            {askPanel}{quote.belowCost.length > 0 && <BelowCost quote={quote} cart={cart} />}{problemMessage}
        </SellCart>;
    }

    const term = search.trim().toLowerCase();
    const matches = catalog.products.filter(product => (category === null || product.category_id === category)
        && (!term || [product.name, product.sku, product.barcode].some(value => value?.toLowerCase().includes(term))));
    const best = !term && category === null ? catalog.top.map(id => products.get(id)).filter(Boolean) : [];
    const others = matches.filter(product => !best.includes(product));
    const groups = [[best.length && (catalog.soldBefore ? 'sell.best' : 'sell.newest'), best], [best.length && others.length && 'sell.others', others.slice(0, shown)]];
    const tile = product => <SellTile key={product.id} product={product} row={rows.get(product.id)} flag={flags[product.id]} onAdd={() => add(product)} onTake={() => cart.step(product, -1)} />;

    return <div>
        <div className="space-y-3 bg-white px-4 pt-3 pb-2 lg:rounded-t-2xl">
            <div className="flex items-start justify-between gap-2">
                <div><h1 className="text-2xl font-extrabold">{t('sell.title')}</h1>
                    <Link href="/shop/sales/cash" className="inline-flex min-h-6 items-center gap-1.5 text-sm text-muted underline"><span aria-hidden="true" className="size-2 rounded-full bg-emerald-700" />{t('sell.box_open')}</Link></div>
                <Link href="/shop/sales/cash#history" className={quietClass}>{t('sell.past')}</Link>
            </div>
            <input type="search" name="product_id_query" maxLength={100} aria-label={t('sell.search')} placeholder={t('sell.search')} className={inputClass + ' bg-soft'} value={search} onKeyDown={enter} onChange={event => { setSearch(event.target.value); setShown(PAGE); }} />
            {!!catalog.categories.length && <div className="flex gap-2 overflow-x-auto pb-1">
                <Chip pressed={category === null} onClick={() => setCategory(null)}>{t('sell.all')}</Chip>
                {catalog.categories.map(item => <Chip key={item.id} pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.name}</Chip>)}
            </div>}
        </div>
        <div className="space-y-3 px-3 py-3">
            {groups.map(([title, list]) => list.length > 0 && <section key={title || 'found'} aria-label={title ? t(title) : t('sell.search')}>
                {!!title && <h2 className="mb-2 text-[17px] font-extrabold">{t(title)}</h2>}
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">{list.map(tile)}</ul>
            </section>)}
            {others.length > shown && <button type="button" className={quietClass + ' w-full'} onClick={() => setShown(shown + PAGE)}>{t('sell.show_more')}</button>}
            {!matches.length && <p className="py-6 text-center text-muted">{t(catalog.products.length ? 'sell.none' : 'sell.no_products')}</p>}
        </div>
        {draft.rows.length > 0 && <div data-total-bar className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 space-y-2 px-3 pb-2 lg:bottom-2">
            {askPanel}{problemMessage}
            {quote.problems.length > 0 && !askOwner.length && <p role="alert" className="rounded-xl bg-red-50 p-3 font-bold text-red-800">{t('sell.fix')}</p>}
            <div className="flex items-center gap-2 rounded-[20px] bg-ink p-2 text-white shadow-lg">
                <button type="button" data-open-cart className="min-w-0 flex-1 py-1 pl-2 text-left" onClick={() => { setView('cart'); window.scrollTo(0, 0); }}>
                    <span data-total className={'block text-2xl leading-tight font-extrabold ' + (quote.updating ? 'opacity-50' : '')}>{quote.total ?? '—'} ETB</span>
                    <span role="status" className="block text-sm text-white/80">{quote.updating ? t('sell.updating') : t(count === 1 ? 'sell.item' : 'sell.items', { n: count })}</span>
                </button>
                <button type="button" data-sell className={sellClass + ' px-6'} disabled={!ready} onClick={goToPayment}>{t('sell.button')}</button>
            </div>
        </div>}
    </div>;
}

export default function Index(props) {
    const { t } = useTranslation();
    const { tills, session, catalog } = props;
    const path = '/shop/sales/drawer/';

    if (session && catalog) {
        return <AccountLayout title="sell.title" bare><Selling key={session} {...props} /></AccountLayout>;
    }

    return <AccountLayout title="sell.title"><div className="space-y-4">
        <p role="status">{t(props.expired ? 'retail.expired' : !props.canSell ? 'retail.history' : 'retail.closed')}</p>
        {!props.canInventory && !props.expired && <p>{t('retail.plan_stock')}</p>}
        {props.canManage && <details open={!tills.length}><summary className="py-3">{t('retail.configure')}</summary>
            <ActionForm path={path+'till.create'} label="retail.configure"><Field label="retail.till" name="name" required maxLength={80}/></ActionForm></details>}
        {props.canOpen && !!tills.length && <ActionForm path={path+'cash.open'} label="retail.open"><label>{t('retail.till')}<select className={inputClass} name="till">{tills.map(till=><option key={till.id} value={till.id}>{till.name}</option>)}</select></label><Field label="retail.float" name="amount" inputMode="decimal" required /></ActionForm>}
        <Card><Link href="/shop/sales/cash" className={quietClass}>{t('sell.cash_box')}</Link></Card>
    </div></AccountLayout>;
}
