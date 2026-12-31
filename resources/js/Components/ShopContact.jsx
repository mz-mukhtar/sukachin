import { useRef, useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { buttonClass, Icon, inputClass, linkClass, quietClass } from './ui';

export default function ShopContact({ shop, product }) {
    const { t, locale } = useTranslation();
    const [feedback, setFeedback] = useState(null);
    const field = useRef(null);
    const message = t(product ? 'work.item_sms' : 'work.shop_sms', { shop: shop.name, product: product?.name });
    async function copy() {
        try { await navigator.clipboard.writeText(message); setFeedback('work.copied'); }
        catch { setFeedback('work.manual_copy'); requestAnimationFrame(() => field.current?.select()); }
    }
    if (!shop.phone) return <p className="text-[0.9375rem] text-muted">{t('work.no_phone')}</p>;

    return <div className="space-y-1">
        <div className="grid grid-cols-2 gap-2.5"><a href={'tel:' + shop.phone} className={product ? quietClass : buttonClass}><Icon name="phone" size={19} />{t('home.call')}</a>
            <a href={'sms:' + shop.phone + '?body=' + encodeURIComponent(message)} className={quietClass}><Icon name="message" size={19} />{t('work.text')}</a></div>
        <div className="flex flex-wrap gap-x-5"><button type="button" className={linkClass + ' text-[0.9375rem]'} onClick={copy}>{t('work.copy_msg')}</button>
            <a href={'sms:' + shop.phone} className={linkClass + ' text-[0.9375rem]'}>{t('work.sms_only')}</a></div>
        {feedback && <p role="status" className="text-[0.9375rem] font-medium">{t(feedback)}</p>}
        {feedback === 'work.manual_copy' && <textarea key={locale} ref={field} className={inputClass} readOnly aria-label={t('work.copy_msg')} value={message} />}
    </div>;
}
