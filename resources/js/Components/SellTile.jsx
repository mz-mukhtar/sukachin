import { group } from '../format';
import { useTranslation } from '../hooks/useTranslation';
import { trimQuantity } from '../quantity';
import { money } from './Retail';
import { Icon, Picture } from './ui';

export const price = minor => money(minor).replace(/\.00$/, '');

export function Photo({ product, className = '' }) {
    return <span className={'block shrink-0 overflow-hidden ' + className}><Picture key={product.image ?? 'none'} url={product.image} name={product.name} /></span>;
}

export default function SellTile({ product, row, flag, onAdd, onTake }) {
    const { t } = useTranslation();
    const left = trimQuantity(product.stock);
    const sold = left === '0';
    const unit = product.unit === 'kg' ? ' ' + t('unit.kg') : '';
    const stock = sold ? t('sell.out') : t(product.low ? 'sell.only_left' : 'sell.in_stock', { n: group(left) + unit });
    const change = 'grid h-11 place-items-center bg-soft text-ink hover:bg-line';

    return <li data-product={product.id} className={'flex min-w-0 flex-col overflow-hidden rounded-tile bg-white ' + (flag ? 'ring-2 ring-berbere' : row ? 'ring-2 ring-forest' : 'shadow-card')}>
        <button type="button" onClick={onAdd} aria-label={t('sell.add', { name: product.name })} className="relative flex flex-1 flex-col pb-2.5 text-left active:bg-soft">
            <Photo product={product} className={'aspect-[4/3] w-full ' + (sold ? 'opacity-45 grayscale' : '')} />
            {row && <span data-qty key={row.quantity} className="bump num absolute top-1.5 right-1.5 min-w-8 rounded-full bg-forest px-2 py-0.5 text-center text-lg text-white ring-2 ring-white"><span className="sr-only">{t('sell.in_cart', { n: '' })}</span>{row.quantity}</span>}
            <span className="num px-2.5 pt-2 text-lg leading-none sm:text-xl">{price(product.selling_price_minor)} <span className="etb">ETB</span>{product.unit === 'kg' && <span className="etb"> / {t('unit.kg')}</span>}</span>
            <span className="mt-1 line-clamp-2 px-2.5 text-sm leading-tight font-medium wrap-anywhere">{product.name}</span>
            {flag ? <span className="mt-1 px-2.5 text-[0.8125rem] font-semibold text-berbere">{flag}</span>
                : <span className={'mt-1 px-2.5 text-[0.8125rem] ' + (sold || product.low ? 'font-semibold text-berbere' : 'text-muted')}>{stock}</span>}
            {!!product.kept?.length && <span data-kept className="mx-2 mt-1.5 rounded-md bg-sun-soft px-1.5 py-0.5 text-[0.8125rem] leading-tight font-medium wrap-anywhere">{product.kept.map(item => t('keep.kept_for', { n: group(trimQuantity(item.quantity)), name: item.name })).join(', ')}</span>}
        </button>
        {row && <div className="grid grid-cols-2 gap-px">
            <button type="button" onClick={onTake} aria-label={t('sell.take', { name: product.name })} className={change}><Icon name="minus" weight={2} /></button>
            <button type="button" onClick={onAdd} aria-label={t('sell.add', { name: product.name })} className={change}><Icon name="plus" weight={2} /></button>
        </div>}
    </li>;
}
