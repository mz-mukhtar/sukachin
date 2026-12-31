import { useTranslation } from '../hooks/useTranslation';
import { buttonClass, Icon, quietClass } from './ui';

export default function ShopContact({ shop, product }) {
    const { t } = useTranslation();
    const message = t(product ? 'work.item_sms' : 'work.shop_sms', { shop: shop.name, product: product?.name });
    if (!shop.phone) return <p className="text-[0.9375rem] text-muted">{t('work.no_phone')}</p>;

    return <div className="grid grid-cols-2 gap-2.5"><a href={'tel:' + shop.phone} className={product ? quietClass : buttonClass}><Icon name="phone" size={19} />{t('home.call')}</a>
        <a href={'sms:' + shop.phone + '?body=' + encodeURIComponent(message)} className={quietClass}><Icon name="message" size={19} />{t('work.text')}</a></div>;
}
