import { Link } from '@inertiajs/react';
import { useState } from 'react';
import clothOf from '../cloth';
import Icon, { Mark } from './Icon';

export { Icon, Mark };

/**
 * The one set of buttons, boxes, panels and rows. Every touch target is at least 44 pixels.
 *
 * Buttons: `buttonClass` is the main thing to do, `quietClass` everything beside it, `sellClass` moves a sale forward
 * (the only yellow button), `dangerClass` stops or removes something, `linkClass` is a plain link in text.
 */
const press = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 py-2.5 text-center text-base leading-tight font-semibold wrap-normal transition-colors active:translate-y-px disabled:pointer-events-none disabled:opacity-45 aria-disabled:opacity-45';

export const inputClass = 'block min-h-12 w-full min-w-0 rounded-control border border-edge bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-muted focus:border-brand focus:outline-3 focus:outline-offset-0 focus:outline-brand/25 disabled:bg-soft disabled:text-muted [&[readonly]]:bg-soft aria-invalid:border-berbere aria-invalid:outline-berbere/25';
export const buttonClass = press + ' bg-brand text-white shadow-press hover:bg-brand-dark';
export const quietClass = press + ' bg-white text-ink shadow-card hover:bg-soft';
export const sellClass = press + ' min-h-14 bg-sun text-lg font-bold text-ink shadow-sun hover:bg-sun-dark';
export const dangerClass = press + ' bg-white text-berbere shadow-card hover:bg-berbere-soft';
export const iconClass = 'grid size-11 shrink-0 place-items-center rounded-control text-ink hover:bg-soft';
export const linkClass = 'inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand underline decoration-brand/35 underline-offset-4 hover:decoration-brand';
export const bigClass = ' min-h-14 w-full text-lg';
/** Buttons at the end of a form: side by side where there is room, the main one first. */
export const formEnd = 'flex flex-col gap-2.5 pt-1 sm:flex-row-reverse sm:justify-start [&>*]:sm:min-w-40';
/** The end of a long form: on a phone its buttons stay above the tabs, Save widest. */
export const stickyEnd = formEnd + ' max-lg:sticky max-lg:bottom-(--tabs) max-lg:z-10 max-lg:-mx-4 max-lg:flex-row-reverse max-lg:border-t max-lg:border-line max-lg:bg-white max-lg:px-4 max-lg:py-3 max-lg:[&>button]:flex-1';

export function Card({ as: Tag = 'section', className = '', flush = false, ...props }) {
    return <Tag className={'min-w-0 rounded-panel bg-white shadow-card ' + (flush ? '' : 'p-5 sm:p-6 ') + className} {...props} />;
}

/** A panel with its own name, and room at the end of the name for a link or a button. */
export function Panel({ title, end, children, className = '', flush = false, ...props }) {
    return <Card flush className={className} {...props}>
        {(title || end) && <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 px-5 pt-4 sm:px-6">{title && <h2 className="text-lg font-bold">{title}</h2>}{end}</div>}
        <div className={flush ? 'pb-1' : 'p-5 pt-2 sm:px-6 sm:pb-6'}>{children}</div>
    </Card>;
}

export function List({ className = '', ...props }) {
    return <ul className={'divide-y divide-line ' + className} {...props} />;
}

/** One line in a list: a picture or icon, what it is, a word about it, and a figure or badge. */
export function Row({ title, detail, end, icon, media, go = false, tone = '', className = '' }) {
    return <span className={'flex min-h-15 items-center gap-3 py-2.5 text-ink ' + className}>
        {media}
        {icon && <span className={'shrink-0 ' + (tone === 'bad' ? 'text-berbere' : 'text-muted')}><Icon name={icon} size={22} weight={1.7} /></span>}
        <span className="min-w-0 flex-1 wrap-anywhere"><span className="block text-base leading-snug font-semibold">{title}</span>{detail && <span className="mt-0.5 block text-sm text-muted">{detail}</span>}</span>
        {end !== undefined && end !== null && end !== '' && <strong className="num shrink-0 text-right text-lg">{end}</strong>}
        {go && <Icon name="next" size={18} className="text-muted" />}
    </span>;
}

export function Chip({ pressed, className = '', ...props }) {
    return <button type="button" aria-pressed={pressed} className={choice(pressed) + ' min-h-11 shrink-0 rounded-full px-4 text-[0.9375rem] font-semibold whitespace-nowrap ' + className} {...props} />;
}
/** How a picked and an unpicked choice look, for chips, tabs and larger choices alike. */
export const choice = on => (on ? 'bg-forest text-white shadow-press' : 'bg-white text-ink shadow-card hover:bg-soft disabled:opacity-45');
export const chipLink = on => choice(on) + ' flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[0.9375rem] font-semibold whitespace-nowrap';

/** Tabs across the top of a screen: one tray, the open one lifted out of it. */
export const trayClass = 'flex gap-1 overflow-x-auto rounded-tile bg-soft p-1';
export const tabClass = on => 'flex min-h-11 flex-auto items-center justify-center gap-2 rounded-[0.55rem] px-2 text-center text-sm leading-tight font-semibold sm:px-3 sm:text-[0.9375rem] ' + (on ? 'bg-white text-ink shadow-card' : 'text-muted hover:text-ink');

export const tones = {
    good: 'bg-tint text-brand-dark', wait: 'bg-sun-soft text-[#6b4a00]', bad: 'bg-berbere-soft text-berbere', plain: 'bg-soft text-ink', info: 'bg-soft text-ink', dark: 'bg-forest text-white',
};
const dots = { good: 'before:bg-[#2f8a63]', wait: 'before:bg-sun-dark', bad: 'text-berbere before:bg-berbere' };
/** How something stands: a small dot and a word. Only trouble colours the word. */
export function Badge({ tone = 'plain', className = '', ...props }) {
    const look = dots[tone] ? 'gap-2 before:size-1.5 before:shrink-0 before:rounded-full ' + dots[tone] : 'rounded-full px-2.5 ' + tones[tone];

    return <span className={'inline-flex items-center py-0.5 text-[0.875rem] leading-snug font-medium wrap-normal ' + look + ' ' + className} {...props} />;
}

const signs = { good: 'check', wait: 'alert', bad: 'alert', info: 'info' };
/** Something to know: it went well, it needs care, or it went wrong. */
export function Notice({ as: Tag = 'div', tone = 'wait', icon = true, className = '', children, ref, ...props }) {
    return <Tag ref={ref} className={'flex items-start gap-3 rounded-tile px-4 py-3 text-[0.9375rem] ' + tones[tone] + ' ' + className} {...props}>
        {icon && signs[tone] && <Icon name={signs[tone]} size={20} className="mt-0.5" />}<div className="min-w-0 flex-1 wrap-anywhere">{children}</div>
    </Tag>;
}

/** Nothing here yet: says so, and offers what to do about it. */
export function Empty({ icon = 'box', children, action, ...props }) {
    return <div className="flex flex-col items-center gap-3 rounded-panel border border-dashed border-edge/60 px-6 py-10 text-center" {...props}>
        <span className="grid size-12 place-items-center rounded-full bg-soft text-muted"><Icon name={icon} /></span><p className="max-w-xs text-muted">{children}</p>{action}
    </div>;
}

/** Opens to show more. The arrow turns with it. */
export function More({ title, children, className = '', summary = {}, inside = 'pb-4', ref, bare = false, ...props }) {
    return <details ref={ref} className={'group/more ' + (bare ? '' : 'rounded-panel bg-white px-5 shadow-card sm:px-6 ') + className} {...props}>
        <summary className="flex min-h-13 items-center justify-between gap-3 py-2 font-semibold" {...summary}><span className="min-w-0 flex-1 wrap-anywhere">{title}</span>
            <Icon name="down" size={18} className="turn text-muted group-open/more:rotate-180" /></summary>
        <div className={inside}>{children}</div>
    </details>;
}

/** An amount with a small ETB after it. */
export function Etb({ children, className = '' }) {
    return <span className={'num whitespace-nowrap ' + className}>{children} <span className="etb">ETB</span></span>;
}

/** Pairs of words and figures down a panel, such as a total and its parts. */
export function Pairs({ rows, className = '' }) {
    return <dl className={'divide-y divide-line ' + className}>{rows.filter(Boolean).map(([label, value], index) => <div key={index} className="flex items-baseline justify-between gap-4 py-2.5"><dt className="max-w-[55%] shrink-0 text-muted">{label}</dt><dd className="min-w-0 text-right font-semibold wrap-anywhere">{value}</dd></div>)}</dl>;
}

export function Pages({ page, t }) {
    if (!page?.prev_page_url && !page?.next_page_url) return null;

    return <nav className="mt-5 flex flex-wrap items-center justify-between gap-3">
        {page.prev_page_url ? <Link className={quietClass} href={page.prev_page_url}><Icon name="back" size={18} />{t('catalogui.previous')}</Link> : <span />}
        {page.next_page_url && <Link className={quietClass} href={page.next_page_url}>{t('catalogui.next')}<Icon name="next" size={18} /></Link>}
    </nav>;
}

/** The first letter of the name on plain stone, in place of a photo. */
export function Cloth({ name, label, plain = false, icon = 'box' }) {
    const { letter, dye } = clothOf(name);

    return <span role={label ? 'img' : undefined} aria-label={label} className="cloth" style={{ '--dye': dye }}>{plain ? <Icon name={icon} size={40} weight={1.2} /> : <span aria-hidden="true">{letter}</span>}</span>;
}

/** A product's photo, or its cloth when there is none. `backup` is tried when the small copy cannot be made. */
export function Picture({ url, backup, name, alt = '', fallback, eager = false, fit = 'object-cover', plain = false, icon }) {
    const [failures, setFailures] = useState(0);
    const source = [url, backup].filter(Boolean)[failures];
    if (!source) return <Cloth name={name} label={fallback} plain={plain} icon={icon} />;

    return <img key={source} src={source} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" onError={() => setFailures(count => count + 1)} className={'size-full ' + fit} />;
}
