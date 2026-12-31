import { group, unitName } from '../../../format';
import { Link, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { ActionForm, Field, send, uploadPhoto, buttonClass, inputClass } from '../../../Components/Retail';
import SellCart from '../../../Components/SellCart';
import SellPay, { SellDone } from '../../../Components/SellPay';
import StartDay from '../../../Components/StartDay';
import Scan from '../../../Components/Scan';
import SellTile from '../../../Components/SellTile';
import { Chip, quietClass, sellClass } from '../../../Components/ui';
import useCart from '../../../hooks/useCart';
import useQuote, { cartPayload } from '../../../hooks/useQuote';
import { refreshPack, saveSale, sendWaiting } from '../../../offlineQueue';
import { getPack, owner } from '../../../offlineStore';
import { noInternet, offlineSelling } from '../../../offlineSelling';
import { useTranslation } from '../../../hooks/useTranslation';
import { trimQuantity } from '../../../quantity';

const PAGE = 60;

/** The owner's warning with both numbers, and the only way to sell below cost. */
function BelowCost({ quote, cart }) {
    const { t } = useTranslation();

    return <section role="alert" className="space-y-2 rounded-2xl border-3 border-amber-700 bg-amber-50 p-4">
        <h2 className="text-xl font-extrabold">{t('retail.below_title')}</h2>
        {quote.belowCost.map(line => <div key={line.product_id}><p className="text-lg font-bold">{line.name} · {group(line.quantity)} {unitName(t, line.unit)}</p>
            <p className="text-lg">{t(quote.taxMode === 'off' ? 'retail.below_sell' : 'retail.below_sell_before_tax')} · {group(line.sell)} ETB</p>
            <p className="text-lg">{t('retail.below_paid')} · {group(line.paid)} ETB</p></div>)}
        <button type="button" className={buttonClass + ' w-full'} onClick={() => cart.setDraft(previous => ({ ...previous, rows: previous.rows.map(row => quote.belowCost.some(line => line.product_id === row.id) ? { ...row, below: true } : row) }))}>{t('retail.sell_anyway')}</button>
    </section>;
}

function Selling({ session, scopeKey, canOverride, canCustomers, canHistory, catalog, keep }) {
    const { t } = useTranslation();
    const storage = 'retail-cart:' + scopeKey + ':' + session;
    const cart = useCart(storage);
    const { draft, setDraft } = cart;
    const quote = useQuote(session, draft);
    const [view, setView] = useState(() => draft.done ? 'done' : draft.pending ? 'pay' : 'sell');
    const [search, setSearch] = useState(''), [category, setCategory] = useState(null), [shown, setShown] = useState(PAGE);
    const [busy, setBusy] = useState(false), [error, setError] = useState('');
    const [photo, setPhoto] = useState(null);
    const [unanswered, setUnanswered] = useState(false);
    // Kept ready so the phone can sell from it if the internet goes.
    useEffect(() => { refreshPack(); }, []);
    // From the kept list: what was held goes into the sale, under the buyer's name.
    useEffect(() => {
        if (!keep || draft.pending || draft.keep?.id === keep.id) return;
        const row = { id: keep.product_id, name: keep.product, unit: keep.unit, selling_price_minor: keep.selling_price_minor, quantity: String(Number(keep.quantity)) };
        setDraft(previous => ({ ...previous, done: undefined, keep: { id: keep.id, code: keep.code, name: keep.name, product_id: keep.product_id }, rows: [...previous.rows.filter(item => item.id !== row.id), row] }));
        setView('sell');
    }, [keep?.id]);
    const running = useRef(false), alert = useRef(null), searchBox = useRef(null), typing = useRef(false);
    // Coming back from a camera that would not open, the person lands in the search box.
    useEffect(() => { if (view === 'sell' && typing.current) { typing.current = false; searchBox.current?.focus(); } }, [view]);
    // The finished screen survives a reload, but not leaving for another page.
    useEffect(() => () => {
        const kept = JSON.parse(localStorage.getItem(storage) || 'null');
        if (kept?.done) localStorage.removeItem(storage);
    }, [storage]);
    const products = new Map(catalog.products.map(product => [product.id, product]));
    const rows = new Map(draft.rows.map(row => [row.id, row]));

    const flags = {};
    for (const line of quote.belowCost) flags[line.product_id] = t('sell.below');
    for (const problem of quote.problems) {
        flags[problem.product_id] = problem.problem === 'retail.price_review' ? t('sell.ask')
            : problem.problem === 'inventory.insufficient_stock' ? t('sell.not_enough', { n: group(trimQuantity(problem.available)) })
            : problem.problem === 'keep.held' ? t('keep.only_free', { n: group(trimQuantity(problem.available)) })
            : t(problem.problem);
    }
    const askOwner = quote.problems.filter(problem => problem.problem === 'retail.price_review');
    // The total on screen must be the price of exactly this cart before money can be taken.
    const ready = quote.current && !quote.error && !quote.problems.length;
    const count = draft.rows.reduce((sum, row) => sum + (row.unit === 'kg' ? 1 : Number(row.quantity) || 0), 0);

    function goToPayment() {
        if (!ready) return;
        // Cash is chosen already, so a cash sale takes the same taps as before there was a choice.
        // The sale gets its one identity here; every way of sending it, from any tab, uses the same one.
        if (!quote.belowCost.length) { setDraft(previous => ({ ...previous, tender: '', method: 'cash', phone: '', key: previous.key || crypto.randomUUID() })); setPhoto(null); }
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
        // With no internet at all, the sale is finished on the screen that can keep it. Where that is switched off,
        // nothing is sent and the cart stays.
        if (!navigator.onLine && !offlineSelling()) { setError(noInternet()); return; }
        if (!navigator.onLine && !draft.pending) { window.location.assign('/offline-sell'); return; }
        running.current = true; setBusy(true); setError(''); setUnanswered(false);
        try {
            const method = draft.method || 'cash';
            const payload = draft.pending || { ...cartPayload(session, draft), method, phone: method === 'cash' ? null : draft.phone || null,
                tender: (method === 'cash' && draft.tender.replace(/,/g, '').trim()) || quote.total, token: quote.token, operation_key: draft.key || crypto.randomUUID() };
            const pending = { ...draft, pending: payload, reviewedTotal: quote.total || draft.reviewedTotal };
            localStorage.setItem(storage, JSON.stringify(pending)); setDraft(pending);
            const result = await send('/shop/sales/checkout', payload);
            // The sale is saved first; a photo that will not send never loses it.
            let picture = 'none';
            if (result.method !== 'cash' && photo) {
                try { await uploadPhoto(result.id, photo, crypto.randomUUID()); picture = 'saved'; }
                catch { picture = 'failed'; }
            }
            const done = { rows: [], tender: '', done: { id: result.id, method: result.method, photo: picture, number: result.number, total: result.total, change: result.change, receipt: result.receipt, replay: result.replay } };
            localStorage.setItem(storage, JSON.stringify(done)); setDraft(done); setView('done'); window.scrollTo(0, 0);
            refreshPack();
        } catch (caught) {
            setUnanswered(!caught.status);
            if (caught.message === 'inventory.key_conflict') {
                // Another tab already sent this sale.
                localStorage.removeItem(storage); cart.clear(); setView('sell');
                setError('pay.already_recorded'); return;
            }
            if (caught.status && caught.status < 500) {
                setDraft(previous => ({ ...previous, pending: null })); quote.refresh();
            }
            // The same sale is asked about again with the same key, so saying only "no internet" cannot sell it twice.
            setError(caught.status ? caught.message : caught.offline && !offlineSelling() ? noInternet() : 'retail.uncertain');
            requestAnimationFrame(() => alert.current?.focus());
        } finally { running.current = false; setBusy(false); }
    }

    /** No reply came: keep the sale on the phone under the same identity, so it can only be recorded once. */
    async function saveOnPhone() {
        const pack = await getPack(owner());
        const pending = draft.pending;
        if (!pack || pack.session !== session || pending.lines.some(line => line.override || line.below_cost)) { setError('pay.cannot_save_here'); return; }
        const reference = 'P-' + pending.operation_key.replaceAll('-', '').slice(0, 6).toUpperCase();
        await saveSale({ key: pending.operation_key, owner: owner(), savedAt: new Date().toISOString(), totalMinor: Math.round(Number(draft.reviewedTotal) * 100), photo, photoKey: crypto.randomUUID(),
            payload: { operation_key: pending.operation_key, reference, price_list: pack.id, sold_at: new Date().toISOString(), total: draft.reviewedTotal, tender: pending.tender, method: pending.method, phone: pending.phone,
                lines: pending.lines.map(line => ({ product_id: line.product_id, quantity: line.quantity })) } });
        cart.clear(); setUnanswered(false); setError(''); setView('sell');
        sendWaiting();
    }

    const problemMessage = <>
        {draft.keep && draft.rows.some(row => row.id === draft.keep.product_id) && <p data-keep className="rounded-xl bg-amber-100 p-3 font-bold">{t('keep.selling_for', { code: draft.keep.code, name: draft.keep.name })}</p>}
        {quote.error && <div role="alert" className="rounded-xl bg-red-50 p-3 font-bold text-red-800"><p>{t(quote.error === 'sell.offline' ? noInternet() : quote.error)}</p>
            <button type="button" className={quietClass} onClick={quote.refresh}>{t('sell.retry')}</button></div>}
        {error && <p ref={alert} role="alert" tabIndex={-1} className="rounded-xl bg-red-50 p-3 font-bold text-red-800">{t(error)}</p>}
        {offlineSelling() && (quote.error === 'sell.offline' || (unanswered && !draft.pending)) && <a data-go-offline className={quietClass + ' w-full'} href="/offline-sell">{t('pay.sell_without_internet')}</a>}
        {offlineSelling() && unanswered && draft.pending && <button type="button" data-save-on-phone className={quietClass + ' w-full'} onClick={saveOnPhone}>{t('pay.save_on_phone')}</button>}
    </>;
    const askPanel = askOwner.length > 0 && <div role="alert" data-ask className="rounded-2xl border-3 border-amber-700 bg-amber-100 p-3 text-ink">
        <p className="text-2xl font-extrabold">{t('sell.ask')}</p>
        {askOwner.map(problem => <div key={problem.product_id} className="mt-1 space-y-1"><p className="text-base font-semibold">{t('sell.ask_detail', { name: problem.name })}</p>
            <button type="button" data-remove={problem.product_id} className={buttonClass + ' w-full'} onClick={() => cart.remove(problem.product_id)}>{t('sell.remove')}</button></div>)}
    </div>;

    if (view === 'done' && draft.done) {
        const keep = picture => setDraft(previous => ({ ...previous, done: { ...previous.done, photo: picture } }));
        const addLater = async file => {
            if (!file) return;
            try { await uploadPhoto(draft.done.id, file, crypto.randomUUID()); keep('saved'); }
            catch { keep('failed'); }
        };

        return <SellDone sale={draft.done} onPhoto={addLater} onNew={() => { cart.clear(); setPhoto(null); setView('sell'); setSearch(''); setCategory(null); router.reload({ only: ['catalog'] }); }} />;
    }
    if (view === 'pay' && (draft.rows.length || draft.pending)) {
        return <SellPay total={draft.pending ? draft.reviewedTotal : quote.total} count={draft.pending ? 0 : count} tax={quote.tax} tender={draft.pending ? draft.pending.tender : draft.tender}
            method={(draft.pending ? draft.pending.method : draft.method) || 'cash'} onMethod={method => setDraft(previous => ({ ...previous, method }))}
            photo={photo} onPhoto={setPhoto} phone={draft.phone || ''} onPhone={phone => setDraft(previous => ({ ...previous, phone }))}
            onTender={tender => setDraft(previous => ({ ...previous, tender }))} pending={!!draft.pending} busy={busy} ready={ready} onBack={() => setView('sell')} onComplete={complete}>
            {problemMessage}
        </SellPay>;
    }
    if (view === 'scan') {
        return <Scan onItem={add} total={quote.total} updating={quote.updating} flags={flags} quantities={Object.fromEntries(draft.rows.map(row => [row.id, row.quantity]))} onClose={() => setView('sell')}
            onType={() => { typing.current = true; setView('sell'); }} onDone={() => setView(draft.rows.length ? 'cart' : 'sell')}>
            {askPanel}{problemMessage}
        </Scan>;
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
                {canHistory !== false && <Link href="/shop/sales/history" className={quietClass}>{t('sell.past')}</Link>}
            </div>
            <div className="flex gap-2">
                <input ref={searchBox} type="search" name="product_id_query" maxLength={100} aria-label={t('sell.search')} placeholder={t('sell.search')} className={inputClass + ' bg-soft'} value={search} onKeyDown={enter} onChange={event => { setSearch(event.target.value); setShown(PAGE); }} />
                <button type="button" data-open-scan className="min-h-12 shrink-0 rounded-[14px] bg-ink px-3 text-sm font-bold text-white" onClick={() => { setView('scan'); window.scrollTo(0, 0); }}>{t('sell.scan')}</button>
            </div>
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
                    <span data-total className={'block text-2xl leading-tight font-extrabold ' + (quote.updating ? 'opacity-50' : '')}>{quote.total ? group(quote.total) : '—'} ETB</span>
                    <span role="status" className="block text-sm text-white/80">{quote.updating ? t('sell.updating') : t(count === 1 ? 'sell.item' : 'sell.items', { n: count })}</span>
                </button>
                <button type="button" data-sell className={sellClass + ' px-6'} disabled={!ready} onClick={goToPayment}>{t('sell.button')}</button>
            </div>
        </div>}
    </div>;
}

export default function Index(props) {
    const { t } = useTranslation();
    const { session, catalog, start } = props;
    const path = '/shop/sales/drawer/';

    if (session && catalog) {
        return <AccountLayout title="sell.title" bare><Selling key={session} {...props} /></AccountLayout>;
    }

    return <AccountLayout title="sell.title"><div className="space-y-4">
        <p role="status">{t(props.expired ? 'retail.expired' : !props.canSell ? 'retail.history' : 'retail.closed')}</p>
        {!props.canInventory && !props.expired && <p>{t('retail.plan_stock')}</p>}
        {start?.can && <StartDay start={start} />}
        {!start?.can && props.canSell && (props.canManage && start
            ? <><p>{t('sell.all_in_use')}</p><ActionForm path={path + 'till.create'} label="sell.add_box" className="[&>button]:w-full">
                <Field label="retail.till" name="name" required maxLength={80} defaultValue={t('sell.cash_box') + ' ' + (props.boxes + 1)} /></ActionForm></>
            : <p>{t('work.no_till')}</p>)}
        <Link href="/shop/sales/cash" className={quietClass}>{t('sell.cash_box')}</Link>
    </div></AccountLayout>;
}
