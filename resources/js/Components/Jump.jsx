import { router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import Icon from './Icon';

/** Ctrl+K on a computer: type a few letters and go to a screen without looking for it in the menu. */
export default function Jump({ places }) {
    const { t } = useTranslation();
    const dialog = useRef(null), box = useRef(null);
    const [words, setWords] = useState(''), [at, setAt] = useState(0);
    const found = places.filter(place => t(place.label).toLocaleLowerCase().includes(words.trim().toLocaleLowerCase()));
    function open() { setWords(''); setAt(0); dialog.current.showModal(); box.current.focus(); }
    useEffect(() => {
        const key = event => {
            if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' || !window.matchMedia('(min-width: 64rem)').matches) return;
            event.preventDefault();
            if (dialog.current.open) dialog.current.close(); else open();
        };
        window.addEventListener('keydown', key);

        return () => window.removeEventListener('keydown', key);
    }, []);
    function go(place) { dialog.current.close(); router.visit(place.url); }
    function move(event) {
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (step && found.length) { event.preventDefault(); setAt((at + step + found.length) % found.length); }
        if (event.key === 'Enter' && found[at]) { event.preventDefault(); go(found[at]); }
    }

    return <>
        <button type="button" onClick={open} aria-haspopup="dialog" className="hidden min-h-10 w-48 items-center gap-2.5 rounded-control bg-page px-3 text-left text-[0.9375rem] text-muted ring-1 ring-line ring-inset hover:bg-soft xl:flex 2xl:w-72">
            <Icon name="search" size={18} /><span className="flex-1 truncate">{t('work.jump')}</span><kbd className="rounded bg-white shadow-card px-1.5 font-sans text-xs font-semibold">Ctrl K</kbd></button>
        <dialog ref={dialog} aria-label={t('work.jump')} className="mx-auto mt-[12vh] w-[min(34rem,calc(100%-2rem))] overflow-hidden rounded-panel bg-white p-0 shadow-2xl" onClick={event => event.target === dialog.current && dialog.current.close()}>
            <label className="flex items-center gap-3 border-b border-line px-4"><Icon name="search" size={20} className="text-muted" /><span className="sr-only">{t('work.jump')}</span>
                <input ref={box} type="text" role="combobox" aria-expanded="true" aria-controls="jump-list" autoComplete="off" placeholder={t('work.jump')} className="h-14 w-full bg-transparent text-lg focus:outline-none" value={words} onChange={event => { setWords(event.target.value); setAt(0); }} onKeyDown={move} /></label>
            <ul id="jump-list" role="listbox" className="max-h-80 overflow-y-auto p-2">{found.map((place, index) => <li key={place.url + place.label} role="option" aria-selected={index === at}>
                <button type="button" tabIndex={-1} onMouseMove={() => setAt(index)} onClick={() => go(place)} className={'flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left font-medium ' + (index === at ? 'bg-tint text-brand-dark' : '')}><Icon name={place.icon} size={20} className="opacity-70" />{t(place.label)}</button></li>)}
                {!found.length && <li className="p-4 text-center text-muted">{t('buy.nothing')}</li>}</ul>
        </dialog>
    </>;
}
