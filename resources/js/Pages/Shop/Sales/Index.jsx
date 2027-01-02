import { group, unitName } from '../../../format';
import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { ActionForm, Field, send, uploadPhoto, buttonClass } from '../../../Components/Retail';
import SellCart from '../../../Components/SellCart';
import SellPay, { SellDone } from '../../../Components/SellPay';
import StartDay from '../../../Components/StartDay';
import Scan from '../../../Components/Scan';
import SellTile from '../../../Components/SellTile';
import { Chip, Empty, Etb, Icon, iconClass, Notice, quietClass, sellClass } from '../../../Components/ui';
import useCart from '../../../hooks/useCart';
import useWide from '../../../hooks/useWide';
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

    return <section role="alert" className="space-y-3 rounded-panel border-2 border-sun-dark bg-sun-soft p-4">
        <h2 className="text-xl font-bold">{t('retail.below_title')}</h2>
        {quote.belowCost.map(line => <div key={line.product_id}><p className="font-semibold">{line.name}, {group(line.quantity)} {unitName(t, line.unit)}</p>
            <p className="flex justify-between gap-3"><span>{t(quote.taxMode === 'off' ? 'retail.below_sell' : 'retail.below_sell_before_tax')}</span><Etb>{group(line.sell)}</Etb></p>
            <p className="flex justify-between gap-3"><span>{t('retail.below_paid')}</span><Etb>{group(line.paid)}</Etb></p></div>)}
        <button type="button" className={buttonClass + ' w-full'} onClick={() => cart.setDraft(previous => ({ ...previous, rows: previous.rows.map(row => quote.belowCost.some(line => line.product_id === row.id) ? { ...row, below: true } : row) }))}>{t('retail.sell_anyway')}</button>
    </section>;
}

function Selling({ session, scopeKey, canOverride, canCustomers, canHistory, catalog, keep }) {
    const { t } = useTranslation();
    const counting = usePage().props.tools?.cash !== false;
    const wide = useWide();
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
        top();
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
            localStorage.setItem(storage, JSON.stringify(done)); setDraft(done); setView('done'); top();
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
        {draft.keep && draft.rows.some(row => row.id === draft.keep.product_id) && <Notice as="p" data-keep className="font-semibold">{t('keep.selling_for', { code: draft.keep.code, name: draft.keep.name })}</Notice>}
        {quote.error && <Notice tone="bad" role="alert" className="font-semibold"><p>{t(quote.error === 'sell.offline' ? noInternet() : quote.error)}</p>
            <button type="button" className={quietClass + ' mt-2'} onClick={quote.refresh}>{t('sell.retry')}</button></Notice>}
        {error && <Notice as="p" ref={alert} tone="bad" role="alert" tabIndex={-1} className="font-semibold">{t(error)}</Notice>}
        {offlineSelling() && (quote.error === 'sell.offline' || (unanswered && !draft.pending)) && <a data-go-offline className={quietClass + ' w-full'} href="/offline-sell">{t('pay.sell_without_internet')}</a>}
        {offlineSelling() && unanswered && draft.pending && <button type="button" data-save-on-phone className={quietClass + ' w-full'} onClick={saveOnPhone}>{t('pay.save_on_phone')}</button>}
    </>;
    const askPanel = askOwner.length > 0 && <div role="alert" data-ask className="rounded-panel border-2 border-sun-dark bg-sun-soft p-4 text-ink">
        <p className="text-xl font-bold">{t('sell.ask')}</p>
        {askOwner.map(problem => <div key={problem.product_id} className="mt-2 space-y-2"><p>{t('sell.ask_detail', { name: problem.name })}</p>
            <button type="button" data-remove={problem.product_id} className={buttonClass + ' w-full'} onClick={() => cart.remove(problem.product_id)}>{t('sell.remove')}</button></div>)}
    </div>;
    // On a computer the shelf stays where it was; only the ticket beside it changes.
    const top = () => { if (!wide) window.scrollTo(0, 0); };

    /** What is happening to this sale: scanning, the lines, the payment, or the finished receipt. */
    function pane(docked) {
        if (view === 'done' && draft.done) {
            const keep = picture => setDraft(previous => ({ ...previous, done: { ...previous.done, photo: picture } }));
            const addLater = async file => {
                if (!file) return;
                try { await uploadPhoto(draft.done.id, file, crypto.randomUUID()); keep('saved'); }
                catch { keep('failed'); }
            };

            return <SellDone docked={docked} sale={draft.done} onPhoto={addLater} onNew={() => { cart.clear(); setPhoto(null); setView('sell'); setSearch(''); setCategory(null); router.reload({ only: ['catalog'] }); }} />;
        }
        if (view === 'pay' && (draft.rows.length || draft.pending)) {
            return <SellPay docked={docked} total={draft.pending ? draft.reviewedTotal : quote.total} count={draft.pending ? 0 : count} tax={quote.tax} tender={draft.pending ? draft.pending.tender : draft.tender}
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
        if (docked || (view === 'cart' && draft.rows.length)) {
            return <SellCart docked={docked} products={products} cart={cart} quote={quote} flags={flags} canOverride={canOverride} canCustomers={canCustomers} ready={ready && !quote.belowCost.length} onBack={docked ? undefined : () => setView('sell')} onSell={goToPayment}>
                {askPanel}{quote.belowCost.length > 0 && <BelowCost quote={quote} cart={cart} />}{problemMessage}
            </SellCart>;
        }

        return null;
    }

    const alone = !wide && pane(false);
    useEffect(() => {
        // The tabs would sit under the button that takes the money.
        document.body.toggleAttribute('data-busy', Boolean(alone));

        return () => document.body.removeAttribute('data-busy');
    }, [Boolean(alone)]);
    if (alone) return alone;

    const term = search.trim().toLowerCase();
    const matches = catalog.products.filter(product => (category === null || product.category_id === category)
        && (!term || [product.name, product.sku, product.barcode].some(value => value?.toLowerCase().includes(term))));
    const best = !term && category === null ? catalog.top.map(id => products.get(id)).filter(Boolean) : [];
    const others = matches.filter(product => !best.includes(product));
    const groups = [[best.length && (catalog.soldBefore ? 'sell.best' : 'sell.newest'), best], [best.length && others.length && 'sell.others', others.slice(0, shown)]];
    const tile = product => <SellTile key={product.id} product={product} row={rows.get(product.id)} flag={flags[product.id]} onAdd={() => add(product)} onTake={() => cart.step(product, -1)} />;
    // While money is being taken, the products beside it are out of reach, so the sale cannot change under the total.
    const settled = view === 'pay' || view === 'done';

    const shelf = <div inert={wide && settled} className={'min-w-0 ' + (wide && settled ? 'opacity-40 transition-opacity' : '')}>
        <div className="bg-page px-4 pt-3 sm:px-6 lg:px-8 lg:pt-6">
            <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-x-4"><h1 className="text-[1.75rem] leading-tight font-bold lg:text-4xl">{t('sell.title')}</h1>
                    {counting && <Link href="/shop/sales/cash" className="inline-flex min-h-8 items-center gap-2 text-[0.9375rem] text-muted hover:text-ink hover:underline"><span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-[#2f9a6b]" />{t('sell.box_open')}</Link>}</div>
                {canHistory !== false && <Link href="/shop/sales/history" className={quietClass}><Icon name="clock" size={19} />{t('sell.past')}</Link>}
            </div>
        </div>
        <div className="sticky top-0 z-10 space-y-3 bg-page/94 px-4 pt-3 pb-2.5 backdrop-blur-md sm:px-6 lg:top-16 lg:px-8">
            <div className="flex gap-2">
                <label className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-control bg-white pl-3.5 ring-1 ring-line focus-within:ring-2 focus-within:ring-brand"><Icon name="search" size={20} className="text-muted" />
                    <input ref={searchBox} type="search" name="product_id_query" maxLength={100} aria-label={t('sell.search')} placeholder={t('sell.search')} className="h-12 w-full min-w-0 rounded-control bg-transparent pr-2 text-base placeholder:text-muted focus:outline-none" value={search} onKeyDown={enter} onChange={event => { setSearch(event.target.value); setShown(PAGE); }} />
                    {search && <button type="button" aria-label={t('directory.clear')} className={iconClass} onClick={() => { setSearch(''); searchBox.current?.focus(); }}><Icon name="close" size={18} /></button>}</label>
                <button type="button" data-open-scan className="flex min-h-12 shrink-0 items-center gap-2 rounded-control bg-forest px-3.5 font-semibold text-white hover:bg-forest-soft" onClick={() => { setView('scan'); top(); }}><Icon name="scan" /><span className="max-[22rem]:sr-only">{t('sell.scan')}</span></button>
            </div>
            {!!catalog.categories.length && <div className="rail lg:mx-0 lg:px-0">
                <Chip pressed={category === null} onClick={() => setCategory(null)}>{t('sell.all')}</Chip>
                {catalog.categories.map(item => <Chip key={item.id} pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.name}</Chip>)}
            </div>}
        </div>
        <div className="space-y-6 px-4 pt-2 pb-5 sm:px-6 lg:px-8 lg:pb-12">
            {groups.map(([title, list]) => list.length > 0 && <section key={title || 'found'} aria-label={title ? t(title) : t('sell.search')}>
                {!!title && <h2 className="mb-2.5 text-lg font-bold">{t(title)}</h2>}
                <ul className="grid grid-cols-3 gap-2 max-[21rem]:grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] sm:gap-3">{list.map(tile)}</ul>
            </section>)}
            {others.length > shown && <button type="button" className={quietClass + ' w-full'} onClick={() => setShown(shown + PAGE)}>{t('sell.show_more')}</button>}
            {!matches.length && <Empty icon="search">{t(catalog.products.length ? 'sell.none' : 'sell.no_products')}</Empty>}
        </div>
        {!wide && draft.rows.length > 0 && <div data-total-bar className="sticky bottom-[calc(var(--tabs)+0.9rem)] z-10 space-y-2 px-3 pb-2">
            {askPanel}{problemMessage}
            {quote.problems.length > 0 && !askOwner.length && <Notice as="p" tone="bad" role="alert" className="font-semibold">{t('sell.fix')}</Notice>}
            <div className="on-dark flex items-center gap-2 rounded-panel bg-forest p-2 text-white shadow-xl shadow-forest/30">
                <button type="button" data-open-cart className="flex min-w-0 flex-1 items-center gap-2 rounded-control py-1 pl-2.5 text-left" onClick={() => { setView('cart'); top(); }}>
                    <span className="min-w-0 flex-1"><span data-total className={'num block truncate text-[1.7rem] leading-none ' + (quote.updating ? 'opacity-50' : '')}>{quote.total ? group(quote.total) : '—'} <span className="etb">ETB</span></span>
                        <span role="status" className="mt-1 block text-sm text-white/75">{quote.updating ? t('sell.updating') : t(count === 1 ? 'sell.item' : 'sell.items', { n: count })}</span></span>
                </button>
                <button type="button" data-sell className={sellClass + ' px-7'} disabled={!ready} onClick={goToPayment}>{t('sell.button')}</button>
            </div>
        </div>}
    </div>;

    if (!wide) return shelf;

    return <div className="grid grid-cols-[minmax(0,1fr)_25rem] 2xl:grid-cols-[minmax(0,1fr)_29rem]">{shelf}
        <aside className="sticky top-16 h-[calc(100dvh-4rem)] border-l border-line bg-white">{pane(true)}</aside></div>;
}

export default function Index(props) {
    const { t } = useTranslation();
    const counting = usePage().props.tools?.cash !== false;
    const { session, catalog, start } = props;
    const path = '/shop/sales/drawer/';

    if (session && catalog) {
        return <AccountLayout title="sell.title" bare><Selling key={session} {...props} /></AccountLayout>;
    }

    return <AccountLayout title="sell.title"><div className="space-y-4">
        <p role="status" className="text-lg text-muted">{t(props.expired ? 'retail.expired' : !props.canSell ? 'retail.history' : 'retail.closed')}</p>
        {!props.canInventory && !props.expired && <Notice as="p">{t('retail.plan_stock')}</Notice>}
        {start?.can && <StartDay start={start} />}
        {!start?.can && props.canSell && (props.canManage && start
            ? <><p>{t('sell.all_in_use')}</p><ActionForm path={path + 'till.create'} label="sell.add_box" className="[&>button]:w-full">
                <Field label="retail.till" name="name" required maxLength={80} defaultValue={t('sell.cash_box') + ' ' + (props.boxes + 1)} /></ActionForm></>
            : <Notice as="p">{t('work.no_till')}</Notice>)}
        {counting && <Link href="/shop/sales/cash" className={quietClass}><Icon name="cash" size={20} />{t('sell.cash_box')}</Link>}
    </div></AccountLayout>;
}
