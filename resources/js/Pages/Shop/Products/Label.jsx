import { Head, Link } from '@inertiajs/react';
import { QRCodeSVG } from 'qrcode.react';
import { bigClass, buttonClass, Icon, iconClass, Notice, quietClass } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

/** One product's QR code, and the two things to do with it. */
export default function Label({ name, shop, url, visible, back, stickersUrl }) {
    const { t } = useTranslation();

    return <main className="mx-auto min-h-screen max-w-4xl px-4 py-4 sm:px-8 lg:py-10"><Head title={t('product.qr')} />
        <header className="mb-5 flex items-center gap-1"><Link className={iconClass + ' -ml-2.5'} href={back} aria-label={t('catalogui.product_details')}><Icon name="back" size={26} /></Link><h1 className="text-[1.75rem] font-bold lg:text-4xl">{t('product.qr')}</h1></header>
        <div className="grid items-start gap-6 md:grid-cols-[22rem_minmax(0,1fr)] md:gap-10">
            <article className="overflow-hidden rounded-3xl bg-white shadow-card text-center wrap-anywhere"><div className="p-5">
                <p className="text-muted">{shop}</p><h2 className="mt-1 text-2xl leading-tight font-bold">{name}</h2>
                <QRCodeSVG value={url} size={240} level="M" marginSize={4} className="mx-auto my-2 max-w-full" />
                {visible && <><p className="font-medium">{t('work.scan')}</p><p className="mt-1 text-sm break-all text-muted">{url}</p></>}</div>
            </article>
            <div className="space-y-4">
                {!visible && <Notice as="p" role="status">{t('sell.label_hidden')}</Notice>}
                <div className="space-y-3 text-lg"><p><strong>{t('sticker.you_scan')}</strong> {t('sticker.you_scan_for')}</p><p><strong>{t('sticker.buyers_scan')}</strong> {t('sticker.buyers_scan_for')}</p></div>
                <Link className={buttonClass + bigClass} href={stickersUrl} data-stickers><Icon name="print" />{t('sticker.title')}</Link>
                <Link className={quietClass + ' w-full'} href={back + '#share'}><Icon name="share" size={20} />{t('share.with_photo')}</Link>
            </div>
        </div>
    </main>;
}
