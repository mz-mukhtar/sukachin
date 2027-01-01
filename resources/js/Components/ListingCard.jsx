import { birr, unitName } from '../format';
import { Link } from '@inertiajs/react';
import { useTranslation } from '../hooks/useTranslation';
import { Availability } from './Storefront';
import { Picture } from './ui';

/** `backup` is tried when the small copy cannot be made. */
export function ProductImage({ name, ...props }) {
    return <Picture {...props} name={name} alt={name} plain />;
}

/** One product as buyers see it in a list: the picture, the price, then its name. The whole card opens it. */
export default function ListingCard({ product, heading: Heading = 'h3', href, shop, eager = false, icon }) {
    const { t } = useTranslation();

    return <div className="group relative flex h-full flex-col">
        <div className="aspect-square overflow-hidden rounded-panel bg-white shadow-card"><div className="size-full transition-transform duration-300 group-hover:scale-[1.03]"><ProductImage icon={icon} eager={eager} key={product.image_url ?? product.id} url={product.card ?? product.image_url} backup={product.card && product.image_url} name={product.name} fallback={t('home.imageUnavailable')} /></div></div>
        <div className="flex min-w-0 flex-1 flex-col pt-2.5">
            <p className="num text-[1.35rem] leading-none">{birr(product.price)} <span className="etb">ETB{product.unit !== 'pcs' && ' / ' + unitName(t, product.unit)}</span></p>
            <Heading className="mt-1.5 line-clamp-2 text-base leading-snug font-medium tracking-normal wrap-anywhere">{href ? <Link className="after:absolute after:inset-0 after:rounded-panel" href={href}>{product.name}</Link> : product.name}</Heading>
            {shop && <p className="mt-0.5 truncate text-sm text-muted">{shop}</p>}
            {product.availability && product.availability !== 'in_stock' && <p className="mt-1.5"><Availability value={product.availability} /></p>}
            {!href && product.description && <p className="mt-2 text-[0.9375rem] text-muted">{product.description}</p>}
        </div>
    </div>;
}

export const productGrid = 'grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 lg:gap-y-9 xl:grid-cols-5';
