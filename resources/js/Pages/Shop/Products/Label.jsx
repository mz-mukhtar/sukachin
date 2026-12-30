import { Head, Link } from '@inertiajs/react';
import { QRCodeSVG } from 'qrcode.react';
import { buttonClass, iconClass, quietClass } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

/** One product's QR code, and the two things to do with it. */
export default function Label({ name, shop, url, visible, back, stickersUrl }) {
    const { t } = useTranslation();

    return <main className="mx-auto min-h-screen max-w-lg space-y-4 px-4 py-4"><Head title={t('product.qr')} />
        <header className="flex items-center gap-2"><Link className={iconClass} href={back} aria-label={t('catalogui.product_details')}>‹</Link><h1 className="text-2xl font-extrabold">{t('product.qr')}</h1></header>
        <article className="rounded-[20px] border border-line bg-white p-4 text-center wrap-anywhere">
            <p className="text-muted">{shop}</p><h2 className="text-xl font-extrabold">{name}</h2>
            <QRCodeSVG value={url} size={220} level="M" marginSize={4} className="mx-auto max-w-full" />
            {visible && <><p>{t('work.scan')}</p><p className="mt-1 text-sm break-all">{url}</p></>}
        </article>
        {!visible && <p role="status" className="rounded-2xl bg-soft p-3">{t('sell.label_hidden')}</p>}
        <p><strong>{t('sticker.you_scan')}</strong> {t('sticker.you_scan_for')}</p>
        <p><strong>{t('sticker.buyers_scan')}</strong> {t('sticker.buyers_scan_for')}</p>
        <Link className={buttonClass + ' min-h-15 w-full text-xl'} href={stickersUrl} data-stickers>{t('sticker.title')}</Link>
        <Link className={quietClass + ' w-full'} href={back + '#share'}>{t('share.with_photo')}</Link>
    </main>;
}
