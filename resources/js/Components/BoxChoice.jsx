import { useTranslation } from '../hooks/useTranslation';
import { inputClass } from './ui';

/** Shows whose box will get the money, and lets it be changed. */
export default function BoxChoice({ boxes, value, onChange }) {
    const { t } = useTranslation();
    if (!boxes.length) return <p role="alert" className="font-bold text-red-800">{t('retail.open_box_first')}</p>;

    return <label className="block font-bold">{t('pay.money_goes_to')}
        <select name="box" data-box className={inputClass + ' mt-1'} value={value} onChange={event => onChange(Number(event.target.value))}>
            {boxes.map(box => <option key={box.id} value={box.id}>{t(box.mine ? 'pay.your_box' : 'pay.their_box', { name: box.name, seller: box.seller })}</option>)}
        </select></label>;
}
