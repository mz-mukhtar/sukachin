import { useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { Card, dangerClass, Icon, inputClass, linkClass, quietClass } from './ui';

const NUMBERS = /^\s*\(?\s*(-?\d{1,3}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)\s*\)?\s*$/;
/** A reading rougher than this could send a buyer to the next street. */
const ROUGH_METRES = 100;

/** Where the shop stands, so "Show the way" leads to the door and not to a search for its name. */
export default function MapSpot({ value, onChange, error }) {
    const { t } = useTranslation();
    const [found, setFound] = useState(null);
    function here() {
        if (!navigator.geolocation) return setFound({ failed: true });
        setFound({ finding: true });
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => { onChange(coords.latitude.toFixed(6) + ', ' + coords.longitude.toFixed(6)); setFound({ metres: Math.round(coords.accuracy) }); },
            () => setFound({ failed: true }), { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    }
    const numbers = value.match(NUMBERS);
    const link = value.match(/https:\/\/\S+/);
    const see = numbers ? `https://www.google.com/maps/search/?api=1&query=${numbers[1]},${numbers[2]}` : link?.[0];

    return <Card className="space-y-4" data-map-spot>
        <div><h2 className="text-lg font-bold">{t('buy.map_title')}</h2><p className="text-[0.9375rem] text-muted">{t('buy.map_help')}</p></div>
        <div><button type="button" data-here disabled={found?.finding} className={quietClass + ' w-full'} onClick={here}><Icon name="pin" size={20} />{t(found?.finding ? 'buy.map_finding' : 'buy.map_here')}</button>
            <p role="status" className={'mt-1.5 text-sm ' + (found?.failed || found?.metres > ROUGH_METRES ? 'font-medium text-berbere' : 'text-muted')}>
                {found?.failed ? t('buy.map_failed') : found?.metres !== undefined ? t(found.metres > ROUGH_METRES ? 'buy.map_rough' : 'buy.map_found', { n: found.metres }) : t('buy.map_here_help')}</p></div>
        <label className="block text-[0.9375rem] font-semibold">{t('buy.map_paste')}
            <input name="map_location" className={inputClass + ' mt-1.5 font-normal'} value={value} maxLength={2000} inputMode="url" placeholder="https://maps.app.goo.gl/…" aria-invalid={!!error} onChange={event => { setFound(null); onChange(event.target.value); }} />
            {error && <span role="alert" className="mt-1.5 block text-sm font-medium text-berbere">{t(error.startsWith('buy.') ? error : 'adminui.invalid_input')}</span>}</label>
        {value && <div className="flex items-center justify-between gap-3">{see ? <a className={linkClass} href={see} target="_blank" rel="noreferrer"><Icon name="globe" size={18} />{t('buy.map_see')}</a> : <span />}
            <button type="button" data-remove-spot className={dangerClass} onClick={() => { setFound(null); onChange(''); }}>{t('buy.map_remove')}</button></div>}
    </Card>;
}
