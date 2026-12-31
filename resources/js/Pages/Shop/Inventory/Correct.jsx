import { Link, router } from '@inertiajs/react';
import { useRef, useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { Field, send } from '../../../Components/Retail';
import Stepper from '../../../Components/Stepper';
import { bigClass, buttonClass, Card, choice, Notice, quietClass } from '../../../Components/ui';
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

    return <AccountLayout title={seen.first ? 'retail.first_stock' : 'retail.correct_stock'} back={backUrl}>
        <form className="space-y-4" onSubmit={submit}>
            {error && <Notice as="p" ref={message} tone="bad" tabIndex={-1} role="alert" className="text-base!">{t(error)}{error === 'retail.stock_changed' && ` ${t('retail.app_says')} ${seen.current} ${unit}`}</Notice>}
            <Card className="space-y-6">
                <div><h2 className="text-xl font-bold break-words">{product.name}</h2>
                    <p className="mt-1 text-lg text-muted">{t('retail.app_says')} <strong className="num text-xl text-ink">{seen.current}</strong> {unit}</p></div>
                <div><label htmlFor="count" className="block text-lg font-semibold">{t(seen.first ? 'retail.how_many_have' : 'retail.how_many_see')}</label>
                    <Stepper className="mt-2" less={t('retail.one_less')} more={t('retail.one_more')} onLess={() => setCount(stepQuantity(count || seen.current, -1))} onMore={() => setCount(stepQuantity(count || seen.current, 1))}>
                        <input id="count" name="count" required inputMode="decimal" autoComplete="off" className="num h-16 w-full min-w-0 rounded-control bg-transparent text-center text-4xl focus:bg-white focus:outline-2 focus:outline-brand" value={count} onChange={e => setCount(e.target.value)} /></Stepper></div>
                {!seen.first && <fieldset><legend className="text-lg font-semibold">{t('retail.why_different')}</legend>
                    <div className="mt-2 grid grid-cols-2 gap-2.5">{reasons.map(name => <button key={name} type="button" aria-pressed={reason === name} data-reason={name}
                        className={choice(reason === name) + ' min-h-13 rounded-tile px-3 font-semibold'} onClick={() => setReason(name)}>{t(`retail.reason_${name}`)}</button>)}</div></fieldset>}
                {seen.missing && <Notice as="p" role="status">{t('pay.count_settles')}</Notice>}
                {more && seen.askCost !== false && <Field label="retail.paid_each" name="unit_cost" required inputMode="decimal" value={unitCost} onChange={e => setUnitCost(e.target.value)} />}
            </Card>
            {changed && <p role="status" className="rounded-panel bg-forest p-5 text-2xl font-bold text-white">{t('retail.stock_from_to', { from: seen.current, to: count })}</p>}
            <button className={buttonClass + bigClass} disabled={busy || !changed || (!seen.first && !reason)}>{t(busy ? 'authui.working' : 'retail.save_count')}</button>
            <Link className={quietClass + ' w-full'} href={backUrl}>{t('catalogui.cancel')}</Link>
        </form>
    </AccountLayout>;
}
