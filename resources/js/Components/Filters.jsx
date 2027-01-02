import { useEffect, useId, useState } from 'react';
import { CITIES } from '../cities';
import { useTranslation } from '../hooks/useTranslation';
import shopTypeLabel, { shopTypeIcon } from '../shopTypes';
import { Icon, inputClass } from './ui';

const RANGES = [['', '100'], ['100', '500'], ['500', '2000'], ['2000', '']];
const PRICE = '[0-9]{1,8}(\\.[0-9]{1,2})?';
const amount = value => Number(value).toLocaleString('en-US');

export const priceLabel = (t, min, max) => (!min ? t('filter.up_to', { n: amount(max) }) : !max ? t('filter.over', { n: amount(min) }) : amount(min) + ' – ' + amount(max));

export const sectionLabel = (t, section) => (section.key.startsWith('n:') ? section.name : t('goods.' + section.key));

const choice = on => 'flex min-h-11 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-[0.9375rem] lg:min-h-9 ' + (on ? 'bg-tint font-bold text-brand' : 'hover:bg-soft');

function Group({ title, children }) {
    return <div className="border-t border-line px-2 py-3 first:border-0"><h2 className="mb-1.5 px-2.5 text-sm font-bold tracking-normal">{title}</h2>{children}</div>;
}

/**
 * Every way of narrowing the products. With `instant` a press takes effect at once, as beside the results on a computer;
 * without it the choices wait for the phone sheet's own button.
 */
export default function Filters({ value, onChange, types, sections, areas, instant = false }) {
    const { t } = useTranslation();
    const list = useId();
    const [typed, setTyped] = useState(value);
    const [all, setAll] = useState(false);
    const shown = all ? sections : sections.filter((section, index) => index < 8 || section.key === value.section);
    useEffect(() => { setTyped(value); }, [value.area, value.min, value.max]);
    const text = instant ? typed : value;
    const set = changes => onChange({ ...value, ...changes });
    const type = (key, next) => (instant ? setTyped(current => ({ ...current, [key]: next })) : set({ [key]: next }));
    const apply = event => { event.preventDefault(); set({ area: typed.area.trim(), min: typed.min, max: typed.max }); };
    const Fields = instant ? 'form' : 'div';
    const number = (key, label) => <input name={key} inputMode="decimal" pattern={PRICE} maxLength={11} aria-label={t(label)} placeholder={t(label)} value={text[key]} onChange={event => type(key, event.target.value)} className={inputClass + ' min-w-0 px-2.5! lg:min-h-10!'} />;

    return <>
        <Fields onSubmit={instant ? apply : undefined}>
            <Group title={t('filter.location')}>
                <div className="space-y-2 px-2.5">
                    <select name="city" aria-label={t('filter.city')} value={value.city} onChange={event => set({ city: event.target.value, area: '' })} className={inputClass + ' lg:min-h-10!'}>
                        <option value="">{t('filter.all_cities')}</option>{CITIES.map(key => <option key={key} value={key}>{t('city.' + key)}</option>)}
                    </select>
                    <input name="area" list={list} maxLength={80} aria-label={t('filter.area')} placeholder={t('filter.area_ph')} value={text.area} onChange={event => type('area', event.target.value)} className={inputClass + ' lg:min-h-10!'} />
                    <datalist id={list}>{areas.map(area => <option key={area} value={area} />)}</datalist>
                </div>
                {areas.length > 0 && <ul className="mt-1.5">{areas.slice(0, 8).map(area => <li key={area}><button type="button" aria-pressed={value.area === area} className={choice(value.area === area)} onClick={() => set({ area: value.area === area ? '' : area })}><Icon name="pin" size={18} /><span className="truncate">{area}</span></button></li>)}</ul>}
            </Group>
            <Group title={t('filter.price')}>
                <ul>{RANGES.map(([min, max]) => { const on = value.min === min && value.max === max; return <li key={min + '-' + max}><button type="button" aria-pressed={on} className={choice(on)} onClick={() => set(on ? { min: '', max: '' } : { min, max })}>{priceLabel(t, min, max)}</button></li>; })}</ul>
                <div className="mt-2 flex items-center gap-2 px-2.5">{number('min', 'filter.min')}<span aria-hidden="true">–</span>{number('max', 'filter.max')}</div>
            </Group>
            {instant && <button className="sr-only">{t('filter.apply')}</button>}
            {instant && (typed.min !== value.min || typed.max !== value.max || typed.area !== value.area) && <div className="px-4 pb-2"><button className="min-h-10 w-full rounded-control bg-brand font-semibold text-white">{t('filter.apply')}</button></div>}
        </Fields>
        <div className="border-t border-line px-4 py-1.5">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[0.9375rem] font-semibold"><input type="checkbox" name="stock" checked={value.stock === '1'} onChange={event => set({ stock: event.target.checked ? '1' : '' })} />{t('filter.stock')}</label>
        </div>
        {sections.length > 0 && <Group title={t('pick.category')}>
            <ul>{[{ key: '' }, ...shown].map(section => <li key={section.key || 'all'}>
                <button type="button" data-section={section.key || 'all'} aria-pressed={value.section === section.key} className={choice(value.section === section.key)} onClick={() => set({ section: section.key })}>
                    <span className="min-w-0 flex-1 wrap-anywhere">{section.key ? sectionLabel(t, section) : t('sell.all')}</span>{section.count && <span className="num shrink-0 text-sm text-muted">{section.count}</span>}
                </button>
            </li>)}</ul>
            {sections.length > 8 && <button type="button" className="min-h-10 px-2.5 text-sm font-semibold underline" onClick={() => setAll(!all)}>{t(all ? 'pick.less' : 'pick.more')}</button>}
        </Group>}
        {(types.length > 1 || value.category) && <Group title={t('filter.shop_type')}>
            <ul>{[['', 'layers', t('sell.all')], ...types.map(key => [key, key === 'other' ? 'other' : shopTypeIcon(key), shopTypeLabel(t, key)])].map(([key, icon, label]) => <li key={key || 'all'}>
                <button type="button" data-kind={key || 'all'} aria-pressed={value.category === key} className={choice(value.category === key)} onClick={() => set({ category: key })}><Icon name={icon} size={19} />{label}</button>
            </li>)}</ul>
        </Group>}
    </>;
}
