import { useEffect, useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import shrinkImage from '../shrinkImage';
import { Icon, Notice, quietClass } from './ui';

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
        {preview ? <div className="flex items-center gap-4 rounded-tile bg-tint p-3">
            <img src={preview} alt={t('pay.photo_of_payment')} data-preview className="h-36 w-24 shrink-0 rounded-control bg-ink object-contain" />
            <div className="space-y-2"><p className="text-lg font-semibold text-brand-dark">{t('pay.photo_added')}</p><p className="text-[0.9375rem]">{t('pay.photo_check')}</p>
                <label className={quietClass}><Icon name="camera" size={19} />{t('pay.take_again')}{input}</label></div>
        </div> : <label className="flex flex-col items-center gap-1 rounded-tile border-2 border-dashed border-brand/45 bg-tint/60 px-4 py-6 text-center text-brand-dark hover:bg-tint">
            <Icon name="camera" size={32} /><span className="mt-1 text-lg font-semibold">{t(busy ? 'authui.working' : 'pay.take_photo')}</span><span className="text-[0.9375rem]">{t('pay.photo_help')}</span>{input}
        </label>}
        {failed && <Notice as="p" tone="bad" role="alert" className="font-semibold">{t('pay.photo_unreadable')}</Notice>}
    </div>;
}
