import { router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { GOODS, goodsFor } from '../goods';
import { Errors } from './Catalog';
import { buttonClass, Icon, inputClass, quietClass } from './ui';

/**
 * Adding a category: press ready names, as many as the shop sells, or type one that is not there.
 * One box both searches the list and names a new one.
 */
export default function CategoryPicker({ action, added, shopKind, close }) {
    const { t } = useTranslation();
    const { errors } = usePage().props;
    const [typed, setTyped] = useState('');
    const [busy, setBusy] = useState(false);
    const name = typed.trim(), wanted = name.toLowerCase();
    const keys = goodsFor(shopKind).filter(key => !wanted || t('goods.' + key).toLowerCase().includes(wanted));
    const exact = goodsFor(shopKind).find(key => t('goods.' + key).toLowerCase() === wanted);
    const own = GOODS[shopKind] ?? [];
    const save = (data, done) => router.post(action, data, { preserveScroll: true, preserveState: true, onStart: () => setBusy(true), onFinish: () => setBusy(false), onSuccess: done });
    function submit(event) {
        event.preventDefault();
        if (!name || busy) return;
        save(exact ? { name: t('goods.' + exact), standard_key: exact } : { name }, () => { setTyped(''); close(); });
    }
    const chips = list => <ul className="flex flex-wrap gap-2">{list.map(key => { const has = added.includes(key); return <li key={key}>
        <button type="button" data-ready={key} disabled={has || busy} onClick={() => save({ name: t('goods.' + key), standard_key: key })} className={'flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-left text-[0.9375rem] font-medium ' + (has ? 'border-transparent bg-tint text-brand' : 'border-line bg-white hover:border-brand')}>
            <Icon name={has ? 'check' : 'plus'} size={16} />{t('goods.' + key)}
        </button>
    </li>; })}</ul>;
    const group = (title, list) => list.length > 0 && <div><h3 className="mb-2 text-sm font-bold tracking-normal text-muted">{title}</h3>{chips(list)}</div>;

    return <form onSubmit={submit} className="space-y-4">
        <h2 id="resource-title" className="text-2xl font-bold">{t('pick.title')}</h2>
        <p className="-mt-2 text-[0.9375rem] text-muted">{t('pick.help')}</p>
        <Errors errors={errors} />
        <input name="name" value={typed} onChange={event => setTyped(event.target.value)} maxLength={255} autoComplete="off" aria-label={t('pick.search')} placeholder={t('pick.search')} className={inputClass} />
        {name && !exact && <button data-own disabled={busy} className={buttonClass + ' w-full'}><Icon name="plus" size={18} />{t('pick.create', { name })}</button>}
        <div className="max-h-[42dvh] space-y-4 overflow-y-auto pb-1">
            {group(t('pick.suggested'), keys.filter(key => own.includes(key)))}
            {group(t(own.length ? 'pick.others' : 'pick.ready'), keys.filter(key => !own.includes(key)))}
        </div>
        <button type="button" data-done className={quietClass + ' w-full'} onClick={close}>{t('pick.done')}</button>
    </form>;
}
