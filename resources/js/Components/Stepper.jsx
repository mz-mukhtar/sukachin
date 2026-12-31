import { Icon, iconClass } from './ui';

/** Less, how many, more. `children` is the number itself: a box to type in, or just the figure. */
export default function Stepper({ less, more, onLess, onMore, children, className = '', ...props }) {
    const key = iconClass + ' bg-white ring-1 ring-line hover:bg-tint';

    return <div className={'flex items-center gap-1 rounded-tile bg-soft p-1 ' + className} {...props}>
        <button type="button" aria-label={less} className={key} onClick={onLess}><Icon name="minus" weight={2.4} /></button>
        {children}
        <button type="button" aria-label={more} className={key} onClick={onMore}><Icon name="plus" weight={2.4} /></button>
    </div>;
}
