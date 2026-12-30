import { QRCodeCanvas } from 'qrcode.react';
import { useEffect, useRef, useState } from 'react';
import Switch from './Switch';
import { buttonClass, quietClass } from './ui';
import { group, unitName } from '../format';
import { useTranslation } from '../hooks/useTranslation';
import sharePicture from '../sharePicture';

/** Telegram, Facebook and Instagram open links inside their own browser, where the phone's share menu often fails. */
const insideAnotherApp = () => /FBAN|FBAV|FB_IAB|Instagram|Telegram|; wv\)/i.test(navigator.userAgent) || 'TelegramWebviewProxy' in window;

function copyByHand(text) {
    const box = document.createElement('textarea');
    box.value = text;
    box.style.position = 'fixed';
    box.style.opacity = '0';
    document.body.append(box);
    box.select();
    let copied = false;
    try {
        copied = document.execCommand('copy');
    } catch {
        // Said below.
    }
    box.remove();

    return copied;
}

/** Started while the tap still counts, so it works beside the share menu. */
const copy = text => (navigator.clipboard?.writeText ? navigator.clipboard.writeText(text).then(() => true, () => copyByHand(text)) : Promise.resolve(copyByHand(text)));

/**
 * The one "Share" button, the same for staff and buyers. It is given only what the public product page shows.
 * The picture is made before anyone taps, so the share menu opens at once.
 */
export default function ShareBox({ shop, product, sharing, described = false, preview = false }) {
    const { t } = useTranslation();
    const [priceOn, setPriceOn] = useState(true);
    const [made, setMade] = useState({ key: null, picture: null });
    const [note, setNote] = useState(null), [shown, setShown] = useState(null), [held, setHeld] = useState(false);
    const qr = useRef(null);
    const inside = insideAnotherApp();
    const price = priceOn && product.price !== null ? group(String(product.price).replace(/\.00$/, '')) + ' ETB' + (product.unit === 'kg' ? ' / ' + unitName(t, 'kg') : '') : null;
    const description = described && product.description ? Array.from(product.description.replace(/\s+/g, ' ').trim()).slice(0, 160).join('') : null;
    const message = [product.name, price, description, shop.name, shop.phone, sharing.link].filter(Boolean).join('\n');
    const key = [product.name, price, shop.name, shop.address, shop.phone, sharing.link, ...sharing.pictures].join('|');
    const picture = made.key === key ? made.picture : null;

    useEffect(() => {
        let gone = false;
        sharePicture({ name: product.name, price, shop: shop.name, place: shop.address, phone: shop.phone, pictures: sharing.pictures, qr: qr.current })
            .then(result => !gone && setMade({ key, picture: result }), () => !gone && setMade({ key, picture: false }));

        return () => { gone = true; };
    }, [key]);

    function say(copied, words, text) {
        setNote(copied ? words : 'share.copy_yourself');
        // When copying is not allowed, the text is put on screen instead.
        setShown(copied ? null : text);
    }
    function share() {
        setNote(null);
        const copied = copy(message);
        const withPicture = picture && navigator.canShare?.({ files: [picture.file] });
        if (navigator.share) {
            // Closing the menu without choosing is not a fault.
            navigator.share(withPicture ? { files: [picture.file], text: message } : { text: message }).catch(() => {});
        }
        copied.then(done => say(done, 'share.text_copied', message));
    }
    function copyLink() {
        copy(sharing.link).then(done => say(done, 'share.link_copied', sharing.link));
    }
    function save() {
        if (inside) {
            // These browsers ignore downloads; pressing and holding the picture saves it.
            setHeld(true);
            return;
        }
        const link = document.createElement('a');
        link.href = picture.url;
        link.download = 'product.jpg';
        document.body.append(link);
        link.click();
        link.remove();
        setNote('share.saved');
    }

    return <section id="share" data-share className="scroll-mt-4 space-y-2">
        <QRCodeCanvas ref={qr} value={sharing.link} size={640} level="M" marginSize={2} className="hidden!" />
        {inside ? <button type="button" data-copy-link className={buttonClass + ' min-h-15 w-full text-xl'} onClick={copyLink}>{t('share.copy_link')}</button>
            : <button type="button" data-share-button className={buttonClass + ' min-h-15 w-full text-xl'} disabled={made.key !== key} onClick={share}>
                {t(made.key === key ? 'share.button' : 'share.preparing')}</button>}
        {picture !== false && <button type="button" data-save-picture className={quietClass + ' w-full'} disabled={!picture} onClick={save}>{t('share.save')}</button>}
        {note && <p role="status" data-share-note className="rounded-2xl bg-soft p-3 font-semibold">{t(note)}</p>}
        {shown && <p className="rounded-2xl border border-line p-3 text-sm break-all whitespace-pre-line select-all">{shown}</p>}
        {held && <p role="status" className="font-semibold">{t('share.hold_picture')}</p>}
        {/* The space is kept while the picture is drawn, so nothing below jumps when it appears. */}
        {(preview || held) && picture !== false && <div className="mx-auto aspect-[4/5] w-full max-w-72 overflow-hidden rounded-2xl border border-line bg-soft">
            {picture && <img data-share-picture src={picture.url} alt={t('share.picture_of', { name: product.name })} className="size-full" />}</div>}
        {preview && <Switch name="share_price" label={t('share.price')} checked={priceOn} onChange={setPriceOn} />}
    </section>;
}
