import { group } from '../format';
import { useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { trimQuantity } from '../quantity';
import { money } from './Retail';

export const price = minor => money(minor).replace(/\.00$/, '');

export function Photo({ product, className = '' }) {
    const [failed, setFailed] = useState(null);

    return <span className={'grid shrink-0 place-items-center overflow-hidden bg-tint text-2xl font-extrabold text-brand-dark ' + className}>
        {product.image && failed !== product.image
            ? <img src={product.image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="size-full object-cover" onError={() => setFailed(product.image)} />
            : <span aria-hidden="true">{[...product.name][0]}</span>}
    </span>;
}

export default function SellTile({ product, row, flag, onAdd, onTake }) {
    const { t } = useTranslation();
    const left = trimQuantity(product.stock);
    const sold = left === '0';
    const unit = product.unit === 'kg' ? ' ' + t('unit.kg') : '';
    const stock = sold ? t('sell.out') : t(product.low ? 'sell.only_left' : 'sell.in_stock', { n: group(left) + unit });

    return <li data-product={product.id} className={'flex min-w-0 flex-col overflow-hidden rounded-2xl bg-white ' + (flag ? 'ring-3 ring-red-700' : row ? 'ring-3 ring-brand' : 'ring-1 ring-line')}>
        <button type="button" onClick={onAdd} aria-label={t('sell.add', { name: product.name })} className="relative flex flex-1 flex-col pb-2 text-left text-ink">
            <Photo product={product} className="h-18 w-full" />
            {row && <span data-qty className="absolute top-1 right-1 min-w-7 rounded-full bg-brand px-2 py-0.5 text-center text-base font-extrabold text-white"><span className="sr-only">{t('sell.in_cart', { n: '' })}</span>{row.quantity}</span>}
            <span className="line-clamp-2 px-2 pt-1.5 text-sm leading-tight font-semibold wrap-anywhere">{product.name}</span>
            <span className="px-2 pt-0.5 text-base font-extrabold">{price(product.selling_price_minor)} ETB{product.unit === 'kg' && <span className="text-xs font-semibold"> / {t('unit.kg')}</span>}</span>
            {flag ? <span className="px-2 text-[13px] font-bold text-red-800">{flag}</span>
                : <span className={'px-2 text-[13px] ' + (sold || product.low ? 'text-red-800' : 'text-muted')}>{stock}</span>}
            {!!product.kept?.length && <span data-kept className="px-2 text-[13px] font-bold text-amber-900 wrap-anywhere">{product.kept.map(item => t('keep.kept_for', { n: group(trimQuantity(item.quantity)), name: item.name })).join(', ')}</span>}
        </button>
        {row && <div className="grid grid-cols-2 gap-px">
            <button type="button" onClick={onTake} aria-label={t('sell.take', { name: product.name })} className="h-11 bg-brand text-2xl font-bold text-white">−</button>
            <button type="button" onClick={onAdd} aria-label={t('sell.add', { name: product.name })} className="h-11 bg-brand text-2xl font-bold text-white">+</button>
        </div>}
    </li>;
}
