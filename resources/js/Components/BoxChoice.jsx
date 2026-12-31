import { useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { Icon, inputClass, Notice } from './ui';

/** The box picked on screen. A picked box that has since closed gives way to the first one shown. */
export function useBoxChoice(boxes) {
    const [picked, pick] = useState(boxes[0]?.id);
    return [boxes.some(box => box.id === picked) ? picked : boxes[0]?.id, pick];
}

/** Shows whose box the money goes into or out of, and lets it be changed. */
export default function BoxChoice({ boxes, value, onChange, label = 'pay.money_goes_to' }) {
    const { t } = useTranslation();
    if (!boxes.length) return <Notice as="p" tone="bad" role="alert" className="font-semibold">{t('retail.open_box_first')}</Notice>;

    const named = box => t(box.mine ? 'pay.your_box' : 'pay.their_box', { name: box.name, seller: box.seller });

    // A dropdown cuts a long name off, so whose box it is also stands on its own line.
    return <div className="space-y-1.5 text-[0.9375rem] font-semibold">
        {boxes.length > 1 ? <label className="block">{t(label)}
            <select name="box" data-box className={inputClass + ' mt-1.5 font-normal'} value={value} onChange={event => onChange(Number(event.target.value))}>
                {boxes.map(box => <option key={box.id} value={box.id}>{named(box)}</option>)}
            </select></label> : <p>{t(label)}</p>}
        <p data-box-owner className="flex items-center gap-2.5 rounded-tile bg-soft px-3.5 py-3 wrap-anywhere"><Icon name="cash" size={20} className="text-brand" />{named(boxes.find(box => box.id === value) ?? boxes[0])}</p>
    </div>;
}
