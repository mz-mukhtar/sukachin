import { Head, Link } from '@inertiajs/react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { buttonClass, iconClass, inputClass, quietClass } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

/* 70 × 37 mm, three across and eight down on A4; or one 50 × 30 mm label after another. */
const papers = { a4: { each: 24, page: '210mm 297mm' }, roll: { each: 1, page: '50mm 30mm' } };
const MOST = 200;

function Sticker({ shop, product }) {
    return <div className="sticker"><QRCodeSVG value={product.url} level="M" marginSize={1} />
        <div className="sticker-words"><p className="sticker-shop">{shop}</p><p className="sticker-name">{product.name}</p></div></div>;
}

export default function Stickers({ shop, products, needsOrigin, chosen, back }) {
    const { t } = useTranslation();
    const [paper, setPaper] = useState('a4');
    const [counts, setCounts] = useState(() => chosen && products.some(product => product.id === chosen) ? { [chosen]: papers.a4.each } : {});
    const [search, setSearch] = useState('');
    const picked = products.filter(product => counts[product.id] !== undefined);
    const stickers = picked.flatMap(product => Array(counts[product.id]).fill(product));
    const sheets = [];
    for (let at = 0; at < stickers.length; at += papers[paper].each) sheets.push(stickers.slice(at, at + papers[paper].each));
    const words = search.trim().toLocaleLowerCase();
    const found = words ? products.filter(product => counts[product.id] === undefined && product.name.toLocaleLowerCase().includes(words)).slice(0, 8) : [];
    const set = (id, count) => setCounts(current => ({ ...current, [id]: Math.min(MOST, Math.max(0, count)) }));
    const addAll = () => setCounts(current => Object.fromEntries(products.map(product => [product.id, current[product.id] ?? 1])));

    return <main className="sticker-page"><Head title={t('sticker.title')} />
        <style>{`
            .sticker { box-sizing: border-box; display: flex; align-items: center; gap: 2mm; overflow: hidden; padding: 5mm; background: white; color: black; }
            .sticker svg { flex: none; }
            .sticker-words { min-width: 0; overflow: hidden; overflow-wrap: anywhere; }
            .sticker-shop, .sticker-name { display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.2; }
            .sticker-shop { font-size: 7pt; -webkit-line-clamp: 2; }
            .sticker-name { font-size: 9pt; font-weight: 700; -webkit-line-clamp: 4; }
            .paper-a4 .sticker { width: 70mm; height: 37mm; }
            .paper-a4 .sticker svg { width: 27mm; height: 27mm; }
            .paper-roll .sticker { width: 50mm; height: 29.8mm; }
            .paper-roll .sticker svg { width: 19.8mm; height: 19.8mm; }
            .paper-roll .sticker-shop { -webkit-line-clamp: 1; }
            .paper-roll .sticker-name { font-size: 7.5pt; }
            .sheets { display: none; }
            @media print {
                @page { size: ${papers[paper].page}; margin: 0; }
                html, body, #app { background: white !important; margin: 0; padding: 0; min-height: 0; }
                .controls { display: none !important; }
                .sticker-page { margin: 0; padding: 0; max-width: none; }
                .sheets { display: block; }
                .sheet { break-after: page; overflow: hidden; }
                .sheet:last-child { break-after: auto; }
                .paper-a4 .sheet { display: grid; grid-template-columns: repeat(3, 70mm); grid-auto-rows: 37mm; align-content: start; width: 210mm; height: 296.5mm; padding-top: .5mm; box-sizing: border-box; }
            }
        `}</style>
        <div className="controls mx-auto max-w-lg space-y-5 px-4 py-4">
            <header className="flex items-center gap-2"><Link className={iconClass} href={back} aria-label={t('catalogui.previous')}>‹</Link><h1 className="text-2xl font-extrabold">{t('sticker.title')}</h1></header>
            {needsOrigin && <p role="status" className="rounded-2xl bg-amber-100 p-3 font-semibold">{t('directory.origin')}</p>}
            <section><h2 className="mb-2 text-lg font-extrabold">{t('sticker.paper')}</h2>
                <div className="grid grid-cols-2 gap-2">{Object.keys(papers).map(name => <button key={name} type="button" data-paper={name} aria-pressed={paper === name} onClick={() => setPaper(name)}
                    className={'min-h-20 rounded-2xl p-3 text-left ' + (paper === name ? 'bg-ink text-white' : 'bg-soft text-ink')}>
                    <span className="block font-bold">{t('sticker.' + name)}</span><span className="block text-sm">{t('sticker.' + name + '_size')}</span></button>)}</div>
            </section>
            <section className="space-y-2"><h2 className="text-lg font-extrabold">{t('sticker.how_many')}</h2>
                {picked.map(product => <div key={product.id} data-picked={product.id} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 font-bold wrap-anywhere">{product.name}</span>
                    <button type="button" className={iconClass + ' bg-soft'} aria-label={t('sticker.one_less', { name: product.name })} onClick={() => set(product.id, counts[product.id] - 1)}>−</button>
                    <input className={inputClass + ' w-16! text-center'} inputMode="numeric" aria-label={t('sticker.count_of', { name: product.name })} value={counts[product.id]} onChange={event => set(product.id, Number(event.target.value.replace(/\D/g, '')))} />
                    <button type="button" className={iconClass + ' bg-soft'} aria-label={t('sticker.one_more', { name: product.name })} onClick={() => set(product.id, counts[product.id] + 1)}>+</button>
                </div>)}
                <label className="block font-medium">{t('sticker.find')}<input type="search" name="find" className={inputClass + ' mt-1'} value={search} onChange={event => setSearch(event.target.value)} autoComplete="off" /></label>
                {found.map(product => <button key={product.id} type="button" data-found={product.id} className={quietClass + ' w-full justify-start! text-left wrap-anywhere'}
                    onClick={() => { set(product.id, 1); setSearch(''); }}>+ {product.name}</button>)}
                <button type="button" data-add-all className={quietClass + ' w-full'} onClick={addAll}>{t('sticker.add_all')}</button>
            </section>
            {stickers.length > 0 && <section>
                <div className={'paper-' + paper + ' overflow-x-auto rounded-2xl bg-soft p-2'} aria-hidden="true">
                    <div className="mx-auto w-fit border border-line"><Sticker shop={shop} product={stickers[0]} /></div></div>
                <p role="status" data-total className="mt-2 font-semibold">{paper === 'a4' ? t('sticker.total_pages', { n: stickers.length, pages: sheets.length }) : t('sticker.total_roll', { n: stickers.length })}</p>
            </section>}
            <p className="rounded-2xl bg-amber-100 p-3 font-semibold">{t('sticker.full_size')}</p>
            <button type="button" data-print className={buttonClass + ' min-h-15 w-full text-xl'} disabled={!stickers.length} onClick={() => window.print()}>{t('sticker.print', { n: stickers.length })}</button>
        </div>
        <div className={'sheets paper-' + paper}>{sheets.map((sheet, index) => <div key={index} className="sheet">{sheet.map((product, at) => <Sticker key={at} shop={shop} product={product} />)}</div>)}</div>
    </main>;
}
