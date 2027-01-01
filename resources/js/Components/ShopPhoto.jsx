import { router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import shrinkImage from '../shrinkImage';
import { Card, dangerClass, Icon, Notice, quietClass } from './ui';

/** The shop's logo or a photo of it. Saved as soon as it is chosen. */
export default function ShopPhoto({ picture, action, mediaAvailable }) {
    const { t } = useTranslation();
    const form = useForm({ image: null });
    const [state, setState] = useState(null);
    async function choose(event) {
        const input = event.target, file = input.files[0];
        input.value = '';
        form.clearErrors();
        if (!file) return;
        setState('preparing');
        try {
            const image = await shrinkImage(file, 1200);
            setState(null);
            form.transform(() => ({ image }));
            form.post(action, { forceFormData: true, preserveScroll: true });
        } catch {
            setState('unreadable');
        }
    }
    const busy = form.processing || state === 'preparing';

    return <Card className="space-y-3">
        <div className="flex items-center gap-4">
            <span className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-tile bg-page text-muted ring-1 ring-line">{picture ? <img data-shop-picture src={picture} alt="" className="size-full object-contain" /> : <Icon name="store" size={32} />}</span>
            <div><h2 className="text-lg font-bold">{t('buy.shop_picture')}</h2><p className="text-[0.9375rem] text-muted">{t('buy.shop_picture_help')}</p></div>
        </div>
        {mediaAvailable ? <div className="flex flex-wrap gap-2.5">
            <label className={quietClass + ' flex-1 cursor-pointer'}><Icon name="camera" size={20} />{t(busy ? 'authui.working' : picture ? 'buy.change_picture' : 'buy.add_picture')}
                <input type="file" name="shop_picture" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={choose} className="sr-only" /></label>
            {picture && <button type="button" data-remove-picture disabled={busy} onClick={() => router.delete(action, { preserveScroll: true })} className={dangerClass}>{t('buy.remove_picture')}</button>}
        </div> : <Notice as="p" role="status">{t('catalogui.media_unavailable')}</Notice>}
        {state === 'unreadable' && <p role="alert" className="text-sm font-medium text-berbere">{t('catalogui.image_unreadable')}</p>}
        {form.errors.image && <p role="alert" className="text-sm font-medium text-berbere">{t(form.errors.image.startsWith('catalogui.') ? form.errors.image : 'catalogui.image_invalid')}</p>}
    </Card>;
}
