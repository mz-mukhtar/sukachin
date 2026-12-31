import { useForm } from '@inertiajs/react';
import { useState } from 'react';
import { ProductPicture } from './Catalog';
import { buttonClass, Card, dangerClass, Icon, Notice, quietClass } from './ui';
import { useTranslation } from '../hooks/useTranslation';
import shrinkImage from '../shrinkImage';

/** Add, replace or remove the photo of a product that is already saved. */
export default function ProductPhoto({ product, mediaAvailable }) {
    const { t } = useTranslation();
    const image = useForm({ image: null });
    const [photoState, setPhotoState] = useState(null);
    async function choose(event) {
        const input = event.target, file = input.files[0];
        image.setData('image', null);
        image.clearErrors();
        setPhotoState(file ? 'preparing' : null);
        if (!file) return;
        try {
            const smaller = await shrinkImage(file);
            if (input.files[0] !== file) return;
            image.setData('image', smaller);
            setPhotoState(null);
        } catch {
            if (input.files[0] !== file) return;
            input.value = '';
            setPhotoState('unreadable');
        }
    }
    function upload(event) {
        event.preventDefault();
        const element = event.currentTarget;
        if (!image.data.image) return;
        image.transform(data => ({ ...data, lock_version: product.lock_version }));
        image.post(product.image_action, { forceFormData: true, onSuccess: () => { image.reset('image'); element.reset(); } });
    }
    function remove() {
        image.transform(() => ({ lock_version: product.lock_version }));
        image.delete(product.image_delete_action, { onSuccess: () => { image.reset('image'); setPhotoState(null); } });
    }

    return <Card className="space-y-4">
        <div className="mx-auto aspect-square w-full max-w-72 overflow-hidden rounded-tile ring-1 ring-line"><ProductPicture src={product.image_url} name={product.name} /></div>
        {!product.image_url && <p className="text-[0.9375rem] text-muted">{t('owner.no_photo')}</p>}
        {mediaAvailable ? <form onSubmit={upload} className="space-y-3">
            <label className={quietClass + ' w-full'}><Icon name="camera" size={20} />{t(product.image_url ? 'owner.replace_photo' : 'owner.add_photo')}
                <input name="image" type="file" accept="image/png,image/jpeg,image/webp" required disabled={image.processing}
                    aria-invalid={!!image.errors.image} aria-describedby={image.errors.image ? 'photo-error photo-help' : 'photo-help'} onChange={choose} className="sr-only" /></label>
            <p id="photo-help" className="text-sm text-muted">{image.data.image ? image.data.image.name : t('catalogui.image_help')}</p>
            {photoState === 'preparing' && <p role="status" className="text-sm">{t('catalogui.image_preparing')}</p>}
            {photoState === 'unreadable' && <p role="alert" className="text-sm font-medium text-berbere">{t('catalogui.image_unreadable')}</p>}
            {image.errors.image && <p id="photo-error" role="alert" className="text-sm font-medium text-berbere">{t(image.errors.image.startsWith('catalogui.') ? image.errors.image : 'catalogui.image_invalid')}</p>}
            {image.processing && <progress className="w-full accent-brand" aria-label={t('catalogui.upload')} value={image.progress?.percentage} max="100" />}
            {image.data.image && <button disabled={image.processing} className={buttonClass + ' w-full'}>{t(image.processing ? 'authui.working' : 'catalogui.upload')}</button>}
            {product.image_url && <button type="button" disabled={image.processing} onClick={remove} className={dangerClass + ' w-full'}>{t('catalogui.remove_image')}</button>}
        </form> : <Notice as="p" role="status">{t('catalogui.media_unavailable')}</Notice>}
    </Card>;
}
