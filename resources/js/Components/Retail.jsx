import { group } from '../format';
import { router } from '@inertiajs/react';
import { useMoneyRecovery } from './MoneyRecovery';
import { useRef, useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { buttonClass, quietClass, inputClass, Notice, Pages } from './ui';

export { buttonClass, quietClass, inputClass };
export const money = cents => group((Number(cents) / 100).toFixed(2));
export async function send(path, data, method = 'POST') {
    const csrf = decodeURIComponent(document.cookie.split('; ').find(cookie=>cookie.startsWith('XSRF-TOKEN='))?.slice(11) || '');
    let response;
    try {
        response = await fetch(path, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-XSRF-TOKEN': csrf }, body: JSON.stringify(data) });
    } catch (error) {
        error.offline = true;
        throw error;
    }
    // Some actions answer with nothing at all.
    const body = response.status === 204 ? {} : await response.json();
    if (!response.ok) {
        const first = Object.values(body.errors || {}).flat()[0] || body.message;
        const error = new Error(first && /^(retail|inventory|adminui|catalogui|sell|work|pay)\./.test(first) ? first : response.status === 403 ? 'retail.denied' : 'retail.invalid');
        error.status = response.status;
        error.body = body;
        throw error;
    }
    return body;
}
const token = () => decodeURIComponent(document.cookie.split('; ').find(cookie => cookie.startsWith('XSRF-TOKEN='))?.slice(11) || '');

/** Sends a payment photo. The same key sends the same photo once. */
export async function uploadPhoto(sale, photo, key) {
    const body = new FormData();
    body.append('photo', photo);
    body.append('operation_key', key);
    const response = await fetch(`/shop/payments/${sale}/photo`, { method: 'POST', headers: { Accept: 'application/json', 'X-XSRF-TOKEN': token() }, body });
    if (!response.ok) throw new Error('pay.photo_not_saved');
}
export function Pager({ page }) {
    const { t } = useTranslation();

    return <Pages page={page} t={t} />;
}
export function ActionForm({ path, label, values, children, fixed = {}, method = 'POST', after, className = '', recoverable = false, ready = true }) {
    const { t } = useTranslation();
    const [error,setError] = useState(''), [busy,setBusy] = useState(false);
    const recovery = useMoneyRecovery();
    const key = useRef(null), running = useRef(false), message = useRef(null);
    async function submit(event) {
        event.preventDefault();
        if (running.current) return;
        running.current = true;
        const form = event.currentTarget, data = Object.fromEntries(new FormData(form));
        key.current ??= crypto.randomUUID();
        setBusy(true); setError('');
        try {
            if (recoverable) {
                if (await recovery.submit(path, { ...data, ...fixed }, label)) form.reset();
                return;
            }
            const result = await send(path, { ...data, ...fixed, operation_key: key.current }, method);
            key.current = null; form.reset();
            if (after) after(result); else router.reload();
        } catch (e) {
            setError(e.status ? e.message : 'retail.uncertain');
            requestAnimationFrame(() => message.current?.focus());
        } finally { running.current = false; setBusy(false); }
    }
    return <form className={'space-y-4 rounded-panel bg-white shadow-card p-4 sm:p-5 ' + className} onSubmit={submit}>
        {children}{error && <Notice as="p" tone="bad" tabIndex={-1} ref={message} role="alert">{t(error)}</Notice>}
        {ready && <button disabled={busy || (recoverable && recovery.blocked)} className={buttonClass}>{busy ? t('authui.working') : t(label, values)}</button>}
    </form>;
}
export function Field({ label, ...props }) {
    const { t } = useTranslation();
    return <label className="block min-w-0 text-[0.9375rem] font-semibold">{t(label)}<input className={inputClass + ' mt-1.5 font-normal'} {...props} /></label>;
}
