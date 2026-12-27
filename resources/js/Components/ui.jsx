/** The one set of buttons, inputs, cards and lists. Every touch target is at least 44 pixels. */
const press = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-[14px] px-4 py-2.5 text-base font-bold focus:outline-2 focus:outline-offset-2 focus:outline-emerald-700 disabled:opacity-50';

export const inputClass = 'w-full min-w-0 rounded-[14px] border border-stone-400 bg-white px-3 py-2.5 text-base text-ink focus:outline-2 focus:outline-offset-2 focus:outline-emerald-700';
export const buttonClass = press + ' bg-brand text-white hover:bg-brand-dark';
export const quietClass = press + ' bg-soft text-ink hover:bg-tint';
export const sellClass = press + ' min-h-15 bg-sun text-xl font-extrabold text-ink';
export const iconClass = 'grid size-12 shrink-0 place-items-center rounded-[14px] text-ink hover:bg-soft focus:outline-2 focus:outline-emerald-700';

export function Card({ as: Tag = 'section', className = '', ...props }) {
    return <Tag className={'rounded-[20px] border border-line bg-white p-4 ' + className} {...props} />;
}

export function List({ className = '', ...props }) {
    return <ul className={'divide-y divide-line ' + className} {...props} />;
}

export function Row({ title, detail, end, className = '' }) {
    return <span className={'flex min-h-15 items-center gap-3 py-2 text-ink ' + className}>
        <span className="min-w-0 flex-1 wrap-anywhere"><span className="block text-[17px] font-bold">{title}</span>{detail && <span className="block text-[15px] text-muted">{detail}</span>}</span>
        {end && <strong className="shrink-0 text-lg">{end}</strong>}
    </span>;
}

export function Chip({ pressed, className = '', ...props }) {
    return <button type="button" aria-pressed={pressed} className={'min-h-11 shrink-0 rounded-full px-4 text-[15px] font-semibold ' + (pressed ? 'bg-ink text-white' : 'bg-soft text-ink') + ' ' + className} {...props} />;
}
