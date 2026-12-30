import { Head } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import Scan from '../../Components/Scan';
import SellPay from '../../Components/SellPay';
import SellTile, { price } from '../../Components/SellTile';
import WaitingSales, { clock, day } from '../../Components/WaitingSales';
import { Chip, inputClass, quietClass, sellClass } from '../../Components/ui';
import { group, unitName } from '../../format';
import useCart from '../../hooks/useCart';
import { useTranslation } from '../../hooks/useTranslation';
import { CHANGED, saveSale, sendWaiting, serverAnswers, useWaiting } from '../../offlineQueue';
import { lineTotal, milli, money } from '../../offlineQuote';
import { getPack, owner } from '../../offlineStore';
import { trimQuantity } from '../../quantity';

/** The receipt printed before the server has seen the sale. It carries a temporary number that finds it later. */
function PhoneReceipt({ pack, sale }) {
    const { t } = useTranslation();
    const text = [pack.shop.name, pack.shop.phone, `${day(sale.soldAt)} ${clock(sale.soldAt)} · ${sale.reference}`, ...sale.lines.map(line => `${line.name}, ${line.quantity}  ${money(line.total)}`), `${t('sell.total')}: ${money(sale.total)} ETB`, t('sell.not_tax')].filter(Boolean).join('\n');

    return <>
        <article id="cash-receipt" className="space-y-1 rounded-2xl border border-line bg-white p-4 text-ink wrap-anywhere">
            <h2 className="text-center text-xl font-extrabold">{pack.shop.name}</h2>{pack.shop.address && <p className="text-center">{pack.shop.address}</p>}{pack.shop.phone && <p className="text-center">{pack.shop.phone}</p>}
            <p className="border-y-2 border-dashed border-stone-400 py-2">{day(sale.soldAt)} {clock(sale.soldAt)} · <strong data-reference>{sale.reference}</strong><br />{t('sell.sold_by', { name: pack.seller })}</p>
            {sale.lines.map(line => <p key={line.name} className="flex justify-between gap-2"><span>{line.name}, {line.quantity} {unitName(t, line.unit)}</span><span>{money(line.total)}</span></p>)}
            <p className="flex justify-between gap-2 border-t-2 border-dashed border-stone-400 pt-2 text-2xl font-extrabold"><span>{t('sell.total')}</span><span>{money(sale.total)} ETB</span></p>
            <p className="text-center text-muted">{t('sell.not_tax')}</p>
        </article>
        <div className="grid grid-cols-2 gap-2"><button type="button" className={quietClass} onClick={() => window.print()}>{t('sell.print')}</button>
            {navigator.share && <button type="button" className={quietClass} onClick={() => navigator.share({ text }).catch(() => {})}>{t('sell.share')}</button>}</div>
    </>;
}

function Selling({ pack }) {
    const { t } = useTranslation();
    const cart = useCart('retail-cart:' + pack.owner + ':' + pack.session);
    const { draft, setDraft } = cart;
    const queued = useWaiting();
    const [view, setView] = useState('sell'), [search, setSearch] = useState(''), [category, setCategory] = useState(null);
    const [photo, setPhoto] = useState(null), [done, setDone] = useState(null), [problem, setProblem] = useState('');
    const running = useRef(false), searchBox = useRef(null);
    // The sale on screen is already saved. A second tap can arrive before the screen has moved on.
    const finished = useRef(false);

    const pictures = useMemo(() => Object.fromEntries(Object.entries(pack.pictures || {}).map(([url, blob]) => [url, URL.createObjectURL(blob)])), [pack]);
    useEffect(() => () => Object.values(pictures).forEach(URL.revokeObjectURL), [pictures]);

    // What this phone has sold but not sent is already gone from its shelf.
    const products = useMemo(() => {
        const sold = {};
        // A sale the server has accepted is already off the kept list.
        for (const sale of queued.filter(item => !item.sent)) for (const line of sale.payload.lines) sold[line.product_id] = (sold[line.product_id] || 0) + Math.round(Number(line.quantity) * 1000);

        return new Map(pack.products.map(product => [product.id, { ...product, image: pictures[product.image] || null, left: Math.max(0, Math.round(Number(product.stock) * 1000) - (sold[product.id] || 0)) }]));
    }, [pack, queued, pictures]);
    const show = product => ({ ...product, stock: trimQuantity((product.left / 1000).toFixed(3)) });

    const flags = {};
    const lines = draft.rows.map(row => {
        const product = products.get(row.id);
        const quantity = product ? milli(row.quantity, product.unit) : null;
        if (!product) flags[row.id] = t('sell.scan_unknown');
        else if (product.ask_owner) flags[row.id] = t('sell.ask');
        else if (quantity === null) flags[row.id] = t('inventory.invalid_number');
        else if (quantity > product.left) flags[row.id] = t('sell.not_enough', { n: show(product).stock });

        return { id: row.id, name: row.name, unit: row.unit, quantity: row.quantity, ...(product && quantity ? lineTotal(product.selling_price_minor, quantity, pack.tax) : { total: 0, tax: 0 }) };
    });
    const total = lines.reduce((sum, line) => sum + line.total, 0);
    const ready = lines.length > 0 && !Object.keys(flags).length;

    function goToPayment() {
        if (!ready) return;
        finished.current = false;
        setDraft(previous => ({ ...previous, tender: '', method: 'cash', phone: '', key: previous.key || crypto.randomUUID() }));
        setPhoto(null); setView('pay'); window.scrollTo(0, 0);
    }
    async function complete() {
        if (running.current || finished.current || !ready) return;
        running.current = true; setProblem('');
        try {
            const key = draft.key, method = draft.method || 'cash', soldAt = new Date().toISOString();
            const reference = 'P-' + key.replaceAll('-', '').slice(0, 6).toUpperCase();
            const tender = (method === 'cash' && draft.tender.replace(/,/g, '').trim()) || money(total);
            await saveSale({ key, owner: pack.owner, savedAt: soldAt, totalMinor: total, photo: method === 'cash' ? null : photo, photoKey: crypto.randomUUID(),
                payload: { operation_key: key, reference, price_list: pack.id, sold_at: soldAt, total: money(total), tender, method, phone: method === 'cash' ? null : draft.phone || null,
                    lines: draft.rows.map(row => ({ product_id: row.id, quantity: row.quantity })) } });
            finished.current = true;
            setDone({ reference, soldAt, total, lines, change: Math.max(0, Math.round(Number(tender) * 100) - total) });
            cart.clear(); setPhoto(null); setView('done'); window.scrollTo(0, 0);
            sendWaiting();
        } catch {
            setProblem('pay.phone_full');
        } finally { running.current = false; }
    }
    /** The same answers the server gives to a scan, from the stored list. */
    async function lookup(code) {
        const label = /^https?:\/\/[^/?#]+(?:\/[^?#]*)?\/shops\/(\d+)\/products\/(\d+)\/?$/i.exec(code.trim());
        if (label && Number(label[1]) !== pack.tenant) throw new Error('sell.scan_other_shop');
        const term = code.trim().toUpperCase();
        const item = label ? products.get(Number(label[2])) : [...products.values()].find(product => [product.sku, product.barcode].some(value => value && value.trim().toUpperCase() === term));
        if (!item) throw new Error('sell.scan_unknown');
        if (item.left <= 0) throw new Error('sell.scan_out_of_stock');

        return item;
    }
    const add = product => cart.step(product, 1);

    if (view === 'done' && done) {
        return <section data-done className="space-y-3 bg-brand p-4 text-white">
            <h1 className="text-2xl font-extrabold">{t('pay.saved_on_phone')}</h1><p>{t('pay.sends_itself')}</p>
            {done.change > 0 && <p className="text-4xl font-extrabold">{t('sell.change')}: {money(done.change)} ETB</p>}
            <WaitingSales /><PhoneReceipt pack={pack} sale={done} />
            <button type="button" data-new-sale className="h-16 w-full rounded-2xl bg-white text-xl font-extrabold text-ink" onClick={() => { setDone(null); setView('sell'); }}>{t('sell.new_sale')}</button>
        </section>;
    }
    if (view === 'pay' && draft.rows.length) {
        const tax = lines.reduce((sum, line) => sum + line.tax, 0);

        return <SellPay total={money(total)} tax={tax ? money(tax) : null} count={0} tender={draft.tender} onTender={tender => setDraft(previous => ({ ...previous, tender }))}
            method={draft.method || 'cash'} onMethod={method => setDraft(previous => ({ ...previous, method }))} photo={photo} onPhoto={setPhoto}
            phone={draft.phone || ''} onPhone={phone => setDraft(previous => ({ ...previous, phone }))} pending={false} busy={false} ready={ready} onBack={() => setView('sell')} onComplete={complete}>
            {problem && <p role="alert" className="rounded-xl bg-red-50 p-3 font-bold text-red-800">{t(problem)}</p>}
        </SellPay>;
    }
    if (view === 'scan') {
        return <Scan lookup={lookup} onItem={add} total={money(total)} flags={flags} quantities={Object.fromEntries(draft.rows.map(row => [row.id, row.quantity]))}
            onClose={() => setView('sell')} onType={() => setView('sell')} onDone={() => setView('sell')} />;
    }

    const term = search.trim().toLowerCase();
    const matches = [...products.values()].filter(product => (category === null || product.category_id === category) && (!term || [product.name, product.sku, product.barcode].some(value => value?.toLowerCase().includes(term))));
    const best = !term && category === null ? pack.top.map(id => products.get(id)).filter(Boolean) : [];
    const list = [...best, ...matches.filter(product => !best.includes(product))].slice(0, 90);

    return <div>
        <div className="space-y-3 bg-white px-4 py-3">
            <h1 className="text-2xl font-extrabold">{t('pay.offline_title')}</h1>
            <p className="text-sm text-muted">{pack.shop.name} · {pack.seller}</p>
            <div className="flex gap-2">
                <input ref={searchBox} type="search" name="product_id_query" aria-label={t('sell.search')} placeholder={t('sell.search')} className={inputClass + ' bg-soft'} value={search} onChange={event => setSearch(event.target.value)} />
                <button type="button" data-open-scan className="min-h-12 shrink-0 rounded-[14px] bg-ink px-3 text-sm font-bold text-white" onClick={() => setView('scan')}>{t('sell.scan')}</button>
            </div>
            {!!pack.categories.length && <div className="flex gap-2 overflow-x-auto pb-1"><Chip pressed={category === null} onClick={() => setCategory(null)}>{t('sell.all')}</Chip>
                {pack.categories.map(item => <Chip key={item.id} pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.name}</Chip>)}</div>}
        </div>
        <WaitingSales />
        <ul className="grid grid-cols-3 gap-2 p-3 sm:grid-cols-4">{list.map(product => <SellTile key={product.id} product={show(product)} row={draft.rows.find(row => row.id === product.id)} flag={flags[product.id]} onAdd={() => add(product)} onTake={() => cart.step(product, -1)} />)}</ul>
        {draft.rows.length > 0 && <div data-total-bar className="sticky bottom-0 z-10 space-y-2 px-3 pb-2">
            {draft.rows.filter(row => flags[row.id]).map(row => <div key={row.id} className="rounded-2xl bg-amber-100 p-3 font-bold"><p>{row.name}: {flags[row.id]}</p>
                <button type="button" className={quietClass + ' mt-1 w-full bg-white'} onClick={() => cart.remove(row.id)}>{t('sell.remove')}</button></div>)}
            <div className="rounded-[20px] bg-ink p-3 text-white shadow-lg">
                <ul>{draft.rows.map(row => <li key={row.id} data-line={row.id} className="flex items-center justify-between gap-2 py-1"><span className="min-w-0 flex-1 wrap-anywhere">{row.name}</span>
                    <input className="h-11 w-16 rounded-xl bg-white text-center text-lg font-bold text-ink" inputMode="decimal" aria-label={t('sell.quantity', { name: row.name })} value={row.quantity} onChange={event => cart.update(row.id, { quantity: event.target.value })} /></li>)}</ul>
                <div className="flex items-center justify-between gap-2 pt-1"><span data-total className="text-2xl font-extrabold">{group(money(total))} ETB</span>
                    <button type="button" data-sell className={sellClass + ' px-6'} disabled={!ready} onClick={goToPayment}>{t('sell.button')}</button></div>
            </div>
        </div>}
    </div>;
}

/** Opens with no internet. It holds nothing itself: everything comes from what this phone kept. */
export default function Sell() {
    const { t } = useTranslation();
    const { locale, changeLocale } = useTranslation();
    // Not said to be back until the server has answered.
    const [pack, setPack] = useState(undefined), [online, setOnline] = useState(false);
    useEffect(() => {
        const who = owner();
        const load = () => (who ? getPack(who) : Promise.resolve(null)).then(found => setPack(found || null)).catch(() => setPack(null));
        load();
        // Read again after sales are sent, so the stock on screen is the current one.
        window.addEventListener(CHANGED, load);
        let stopped = false;
        const check = async () => { const answered = await serverAnswers(); if (!stopped) setOnline(answered); };
        const lost = () => setOnline(false);
        window.addEventListener('online', check); window.addEventListener('offline', lost);
        const timer = setInterval(check, 5000);
        check();

        return () => { stopped = true; clearInterval(timer); window.removeEventListener(CHANGED, load); window.removeEventListener('online', check); window.removeEventListener('offline', lost); };
    }, []);

    return <div className="mx-auto min-h-screen max-w-3xl bg-page text-ink">
        <Head title={t('pay.offline_title')} />
        <header className="flex items-center justify-between gap-2 px-4 py-2">
            {online ? <a data-back-online className={quietClass} href="/shop/sales">{t('pay.back_online')}</a> : <p role="status" className="font-bold text-red-800">{t('pay.no_internet')}</p>}
            <select aria-label={t('home.language')} value={locale} onChange={event => changeLocale(event.target.value)} className="min-h-11 rounded-lg border border-stone-300 bg-white px-2">
                <option value="en">English</option><option value="am">አማርኛ</option><option value="om">Afaan Oromo</option></select>
        </header>
        {pack === undefined ? <p className="p-4">{t('authui.working')}</p> : pack ? <Selling pack={pack} />
            : <><WaitingSales /><p role="alert" data-no-pack className="m-4 rounded-2xl bg-white p-4 text-lg font-bold">{t('pay.open_online_first')}</p></>}
    </div>;
}
