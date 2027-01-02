import { usePage } from '@inertiajs/react';
import { useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { choice, Icon, Notice } from './ui';

/** The box picked on screen. A picked box that has since closed gives way to the first one shown. */
export function useBoxChoice(boxes) {
    const [picked, pick] = useState(boxes[0]?.id);
    return [boxes.some(box => box.id === picked) ? picked : boxes[0]?.id, pick];
}

/** Shows whose box the money goes into or out of, and lets it be changed. */
export default function BoxChoice({ boxes, value, onChange, label = 'pay.money_goes_to' }) {
    // A shop that does not count its cash box is not told which box the money is in.
    const quiet = usePage().props.tools?.cash === false;
    const { t } = useTranslation();
    if (quiet && boxes.length === 1) return null;
    if (!boxes.length) return <Notice as="p" tone="bad" role="alert" className="font-semibold">{t('retail.open_box_first')}</Notice>;

    const named = box => t(box.mine ? 'pay.your_box' : 'pay.their_box', { name: box.name, seller: box.seller });

    // Names can be long, so each box is a row that wraps. A dropdown would cut them off.
    return <div className="space-y-1.5 text-[0.9375rem] font-semibold">
        <p>{t(label)}</p>
        {boxes.length > 1 ? <div role="radiogroup" aria-label={t(label)} className="space-y-1.5">
            {boxes.map(box => <label key={box.id} className={choice(box.id === value) + ' flex min-h-13 cursor-pointer items-center gap-2.5 rounded-tile px-3.5 py-3 wrap-anywhere'}>
                <input type="radio" className="sr-only" name="box" data-box value={box.id} checked={box.id === value} onChange={() => onChange(box.id)} /><Icon name="cash" size={20} />{named(box)}</label>)}
        </div> : <p data-box-owner className="flex items-center gap-2.5 rounded-tile bg-soft px-3.5 py-3 wrap-anywhere"><Icon name="cash" size={20} className="text-brand" />{named(boxes[0])}</p>}
    </div>;
}
