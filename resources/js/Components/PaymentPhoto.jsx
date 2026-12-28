import { useEffect, useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import shrinkImage from '../shrinkImage';

/** Takes a photo of the customer's payment screen, shows it, and lets it be taken again. */
export default function PaymentPhoto({ photo, onPick, disabled }) {
    const { t } = useTranslation();
    const [preview, setPreview] = useState(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
    useEffect(() => {
        if (!photo) { setPreview(null); return; }
        const url = URL.createObjectURL(photo);
        setPreview(url);

        return () => URL.revokeObjectURL(url);
    }, [photo]);

    async function choose(event) {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;
        setBusy(true); setFailed(false);
        try { onPick(await shrinkImage(file)); }
        catch { onPick(null); setFailed(true); }
        finally { setBusy(false); }
    }
    const input = <input type="file" name="payment_photo" accept="image/*" capture="environment" className="sr-only" disabled={disabled || busy} onChange={choose} />;

    return <div className="space-y-2">
        {preview ? <div className="flex items-center gap-3 rounded-2xl bg-tint p-3">
            <img src={preview} alt={t('pay.photo_of_payment')} data-preview className="h-40 w-28 shrink-0 rounded-xl bg-ink object-contain" />
            <div className="space-y-2"><p className="text-lg font-extrabold text-brand-dark">{t('pay.photo_added')}</p><p>{t('pay.photo_check')}</p>
                <label className="inline-flex min-h-12 cursor-pointer items-center rounded-[14px] bg-white px-4 font-bold">{t('pay.take_again')}{input}</label></div>
        </div> : <label className="flex cursor-pointer flex-col items-center gap-1 rounded-2xl bg-tint px-4 py-6 text-center text-brand-dark">
            <span className="text-xl font-extrabold">{t(busy ? 'authui.working' : 'pay.take_photo')}</span><span>{t('pay.photo_help')}</span>{input}
        </label>}
        {failed && <p role="alert" className="rounded-xl bg-red-50 p-3 font-bold text-red-800">{t('pay.photo_unreadable')}</p>}
    </div>;
}
