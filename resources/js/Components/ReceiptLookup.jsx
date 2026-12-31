import { useEffect, useRef, useState } from 'react';
import { Icon, inputClass, Notice, quietClass } from './ui';
import { useTranslation } from '../hooks/useTranslation';

/** One box to find something and pick it. Once picked it shows as a line with a way to change it. */
export default function ReceiptLookup({ endpoint, name, label, value, selected, onSelect, error, required = false }) {
    const { t } = useTranslation();
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(1);
    const [retry, setRetry] = useState(0);
    const [result, setResult] = useState({ items: [], loading: true });
    const search = useRef(null);
    const changing = useRef(false);
    const picked = Boolean(value && selected);
    useEffect(() => {
        const abort = new AbortController();
        setResult({ items: [], loading: true });
        const timer = setTimeout(async () => {
            const url = new URL(endpoint);
            url.search = new URLSearchParams({ q: query, page });
            try {
                const response = await fetch(url, { signal: abort.signal, headers: { Accept: 'application/json' } });
                if (!response.ok) throw new Error();
                const data = await response.json();
                if (!abort.signal.aborted) setResult(data);
            } catch {
                if (!abort.signal.aborted) setResult({ items: [], failed: true });
            }
        }, 180);
        return () => { abort.abort(); clearTimeout(timer); };
    }, [endpoint, query, page, retry]);
    useEffect(() => {
        if (picked) return;
        search.current?.setCustomValidity(required ? t('inventory.select') : '');
        if (changing.current) { changing.current = false; search.current?.focus(); }
    }, [picked, required, t]);

    function keys(event) {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        if (query && result.items.length === 1) onSelect(result.items[0]);
    }

    return <div className="min-w-0 space-y-2" data-pick={name}>
        <input type="hidden" name={name} value={value ?? ''} />
        {picked ? <div>
            <p className="mb-1.5 text-[0.9375rem] font-semibold">{t(label)}</p>
            <div className="flex min-h-14 items-center gap-3 rounded-control border border-line bg-white py-1.5 pr-1.5 pl-3.5">
                <Icon name="check" size={19} className="text-brand max-sm:hidden" />
                <span className="min-w-0 flex-1 wrap-anywhere"><span className="block font-semibold leading-snug">{selected.name}</span>{selected.sku && <span className="block text-sm text-muted">{selected.sku}</span>}</span>
                <button type="button" data-change className="min-h-11 rounded-control px-3 font-semibold text-brand hover:bg-soft" onClick={() => { changing.current = true; setQuery(''); setPage(1); onSelect(null); }}>{t('work.change')}</button>
            </div>
        </div> : <>
            <label className="block text-[0.9375rem] font-semibold">{t(label)}
                <span className="relative mt-1.5 block"><Icon name="search" size={19} className="absolute top-3.5 left-3.5 text-muted" /><input ref={search} type="search" maxLength={100} name={name + '_query'} placeholder={t('catalogui.search')} aria-invalid={!!error} className={inputClass + ' pl-10.5 font-normal'} value={query} onKeyDown={keys}
                    onChange={event => { setPage(1); setQuery(event.target.value); }} /></span></label>
            {result.items.length > 0 && <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-control border border-line bg-white">
                {result.items.map(item => <li key={item.id}><button type="button" data-value={item.id} className="flex min-h-12 w-full items-center justify-between gap-3 px-3.5 py-2 text-left hover:bg-soft" onClick={() => onSelect(item)}>
                    <span className="min-w-0 font-semibold wrap-anywhere">{item.name}</span>{item.sku && <span className="shrink-0 text-sm text-muted">{item.sku}</span>}</button></li>)}
            </ul>}
        </>}
        {error && <p className="text-sm font-medium text-berbere">{t(error)}</p>}
        {selected?.archived_at && <Notice as="p">{t('inventory.replace_archived')}</Notice>}
        {!picked && <>
            <div role="status" className="text-sm text-muted empty:hidden">{result.loading ? t('authui.working') : result.failed ? t('inventory.lookup_error') : !result.items.length && t('catalogui.empty')}</div>
            {(result.failed || page > 1 || result.more) && <div className="flex gap-2">
                {result.failed && <button type="button" className={quietClass} onClick={() => setRetry(retry + 1)}>{t('catalogui.search')}</button>}
                {page > 1 && <button type="button" className={quietClass} onClick={() => setPage(page - 1)}>{t('catalogui.previous')}</button>}
                {result.more && <button type="button" className={quietClass} onClick={() => setPage(page + 1)}>{t('catalogui.next')}</button>}
            </div>}
        </>}
    </div>;
}
