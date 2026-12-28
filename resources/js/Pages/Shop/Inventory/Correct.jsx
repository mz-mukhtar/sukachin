import { Link, router } from '@inertiajs/react';
import { useRef, useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { Field, send, buttonClass, quietClass, inputClass } from '../../../Components/Retail';
import { useTranslation } from '../../../hooks/useTranslation';
import stepQuantity from '../../../quantity';

const reasons = ['broken', 'lost', 'used', 'miscounted'];

export default function Correct({ product, stock, action, backUrl }) {
    const { t } = useTranslation();
    const [seen, setSeen] = useState(stock);
    const [count, setCount] = useState('');
    const [reason, setReason] = useState(null);
    const [unitCost, setUnitCost] = useState(stock.unit_cost ?? '');
    const [error, setError] = useState(''), [busy, setBusy] = useState(false);
    const attempt = useRef(null), running = useRef(false), message = useRef(null);
    const counted = /^\d+(\.\d{1,3})?$/.test(count);
    const more = counted && Number(count) > Number(seen.current);
    // With stock missing, counting the number already on record still settles it.
    const changed = counted && (seen.missing || Number(count) !== Number(seen.current));
    const unit = t(`catalogui.${product.unit}`);

    async function submit(event) {
        event.preventDefault();
        if (running.current) return;
        running.current = true; setBusy(true); setError('');
        const data = { count, seen: seen.seen, reason: seen.first ? null : reason, unit_cost: more && seen.askCost !== false ? unitCost : null };
        const meaning = JSON.stringify(data);
        // The same answers keep the same key, so a retry after a lost reply is saved only once.
        if (attempt.current?.meaning !== meaning) attempt.current = { meaning, key: crypto.randomUUID() };
        try {
            await send(action, { ...data, operation_key: attempt.current.key });
            router.visit(backUrl);
        } catch (e) {
            if (e.message === 'retail.stock_changed') {
                setSeen(e.body);
                setCount('');
            }
            setError(e.status ? e.message : 'retail.uncertain');
            requestAnimationFrame(() => message.current?.focus());
        } finally { running.current = false; setBusy(false); }
    }

    return <AccountLayout title={seen.first ? 'retail.first_stock' : 'retail.correct_stock'}>
        <form className="space-y-5" onSubmit={submit}>
            <div><h2 className="break-words text-xl font-semibold">{product.name}</h2>
                <p className="text-lg">{t('retail.app_says')} {seen.current} {unit}</p></div>
            {error && <p ref={message} tabIndex={-1} role="alert" className="rounded-lg bg-red-50 p-3 text-lg text-red-800">{t(error)}{error === 'retail.stock_changed' && ` ${t('retail.app_says')} ${seen.current} ${unit}`}</p>}
            <div><label htmlFor="count" className="block text-lg font-semibold">{t(seen.first ? 'retail.how_many_have' : 'retail.how_many_see')}</label>
                <div className="mt-2 flex items-center gap-2">
                    <button type="button" aria-label={t('retail.one_less')} className={quietClass + ' min-w-12 text-2xl'} onClick={() => setCount(stepQuantity(count || seen.current, -1))}>−</button>
                    <input id="count" name="count" required inputMode="decimal" className={inputClass + ' text-center text-2xl'} value={count} onChange={e => setCount(e.target.value)} />
                    <button type="button" aria-label={t('retail.one_more')} className={quietClass + ' min-w-12 text-2xl'} onClick={() => setCount(stepQuantity(count || seen.current, 1))}>+</button>
                </div></div>
            {!seen.first && <fieldset><legend className="text-lg font-semibold">{t('retail.why_different')}</legend>
                <div className="mt-2 grid grid-cols-2 gap-2">{reasons.map(name => <button key={name} type="button" aria-pressed={reason === name} data-reason={name}
                    className={reason === name ? buttonClass : quietClass} onClick={() => setReason(name)}>{t(`retail.reason_${name}`)}</button>)}</div></fieldset>}
            {seen.missing && <p role="status" className="rounded-lg bg-amber-100 p-3 text-lg">{t('pay.count_settles')}</p>}
            {more && seen.askCost !== false && <Field label="retail.paid_each" name="unit_cost" required inputMode="decimal" value={unitCost} onChange={e => setUnitCost(e.target.value)} />}
            {changed && <p role="status" className="text-lg font-semibold">{t('retail.stock_from_to', { from: seen.current, to: count })}</p>}
            <div className="flex flex-wrap gap-2">
                <button className={buttonClass} disabled={busy || !changed || (!seen.first && !reason)}>{t(busy ? 'authui.working' : 'retail.save_count')}</button>
                <Link className={quietClass} href={backUrl}>{t('catalogui.cancel')}</Link>
            </div>
        </form>
    </AccountLayout>;
}
