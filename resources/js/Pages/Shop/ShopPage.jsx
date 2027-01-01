import { Link, useForm } from '@inertiajs/react';
import { useState } from 'react';
import MapSpot from '../../Components/MapSpot';
import SettingsShell from '../../Components/SettingsShell';
import ShopPhoto from '../../Components/ShopPhoto';
import Switch from '../../Components/Switch';
import { bigClass, buttonClass, Card, Icon, inputClass, Notice, quietClass } from '../../Components/ui';
import { CITIES } from '../../cities';
import { useTranslation } from '../../hooks/useTranslation';

const USUAL = { from: '08:00', to: '20:00' };

/** "Shop page and hours": what buyers see, and which days and times the shop is open. */
export default function ShopPage({ shop, days, contactConfirmed, canPublish, action, publicUrl, picture, pictureAction, mediaAvailable }) {
    const { t } = useTranslation();
    const form = useForm({
        from: 'page', name: shop.name ?? '', phone: shop.phone ?? '', address: shop.address ?? '', city: shop.city ?? '', area: shop.area ?? '', map_location: shop.map_location ?? '',
        open_times: Object.fromEntries(days.map(day => [day, shop.open_times ? shop.open_times[day] ?? null : null])),
        ...(canPublish ? { is_public_in_directory: !!shop.is_public_in_directory, confirm_public_contact: contactConfirmed } : {}),
    });
    // Hours are sent only once the owner has set them, so saving a phone number never closes the shop.
    const [hasHours, setHasHours] = useState(!!shop.open_times);
    const setDay = (day, value) => { setHasHours(true); form.setData('open_times', { ...form.data.open_times, [day]: value }); };
    const same = () => { setHasHours(true); form.setData('open_times', Object.fromEntries(days.map(day => [day, { ...(Object.values(form.data.open_times).find(Boolean) ?? USUAL) }]))); };
    function submit(event) {
        event.preventDefault();
        if (form.processing) return;
        form.transform(data => (hasHours ? data : { ...data, open_times: undefined }));
        form.patch(action, { preserveScroll: true });
    }
    const field = (name, label, props = {}) => <label className="block text-[0.9375rem] font-semibold">{t(label)}
        <input name={name} className={inputClass + ' mt-1.5 font-normal'} value={form.data[name]} onChange={event => form.setData(name, event.target.value)} {...props} />
        {form.errors[name] && <span role="alert" className="mt-1.5 block text-sm font-medium text-berbere">{t('adminui.invalid_input')}</span>}</label>;

    return <SettingsShell actions={publicUrl && <Link className={quietClass} href={publicUrl}><Icon name="store" size={19} />{t('buy.see_as_buyer')}</Link>}>
        <form onSubmit={submit}>
            {Object.keys(form.errors).length > 0 && <Notice as="p" tone="bad" role="alert" className="mb-5">{t('adminui.invalid_input')}</Notice>}
            <div className="grid items-start gap-5 xl:grid-cols-2">
                <div className="space-y-5">
                    {canPublish && <Card className={form.data.is_public_in_directory ? 'bg-tint!' : ''}><Switch name="show" label={<span className="text-lg">{t('buy.show_shop')}</span>} checked={form.data.is_public_in_directory} onChange={on => form.setData('is_public_in_directory', on)} />
                        <p className="-mt-1 text-[0.9375rem] text-muted">{t(form.data.is_public_in_directory ? 'buy.shown' : 'buy.hidden')}</p></Card>}
                    <ShopPhoto picture={picture} action={pictureAction} mediaAvailable={mediaAvailable} />
                    <Card className="space-y-5">
                        {field('name', 'adminui.shop_name', { maxLength: 150, required: true })}
                        <div>
                            {field('phone', 'adminui.phone', { type: 'tel', maxLength: 40 })}
                            {canPublish && <label className="mt-2 flex min-h-12 cursor-pointer items-center gap-3 rounded-control bg-page px-3.5 font-semibold"><input type="checkbox" name="confirm_public_contact" checked={form.data.confirm_public_contact} onChange={event => form.setData('confirm_public_contact', event.target.checked)} />{t('buy.buyers_call')}</label>}
                        </div>
                        {field('address', 'buy.where', { maxLength: 500 })}
                        <label className="block text-[0.9375rem] font-semibold">{t('filter.city')}
                            <select name="city" className={inputClass + ' mt-1.5 font-normal'} value={form.data.city} onChange={event => form.setData('city', event.target.value)}>
                                <option value="">{t('filter.city_choose')}</option>{CITIES.map(key => <option key={key} value={key}>{t('city.' + key)}</option>)}
                            </select></label>
                        <div>{field('area', 'filter.area', { maxLength: 80, placeholder: t('filter.area_example'), 'aria-describedby': 'area-help' })}<p id="area-help" className="mt-1.5 text-sm text-muted">{t('filter.area_help')}</p></div>
                    </Card>
                    <MapSpot value={form.data.map_location} onChange={value => form.setData('map_location', value)} error={form.errors.map_location} />
                </div>
                <Card as="fieldset"><legend className="sr-only">{t('buy.when_open')}</legend>
                    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">{t('buy.when_open')}</h2><button type="button" data-same className={quietClass} onClick={same}>{t('buy.same_every_day')}</button></div>
                    {!hasHours && shop.working_hours && <p className="mt-2 text-[0.9375rem] text-muted">{t('buy.old_hours')} {Object.entries(shop.working_hours).filter(([, value]) => value).map(([day, value]) => day + ' ' + value).join(', ')}</p>}
                    <ul className="mt-2 divide-y divide-line">{days.map(day => { const hours = form.data.open_times[day]; return <li key={day} data-day={day}>
                        <Switch name={'open_' + day} label={<span>{t('adminui.' + day)}<span className="ml-2.5 text-[0.9375rem] font-normal text-muted">{hasHours ? (hours ? hours.from + ' – ' + hours.to : t('buy.closed_day')) : ''}</span></span>}
                            checked={hasHours && !!hours} onChange={on => setDay(day, on ? { ...USUAL } : null)} />
                        {hasHours && hours && <div className="flex gap-2.5 pb-3.5">{['from', 'to'].map(end => <label key={end} className="flex-1 text-sm text-muted">{t('buy.' + end)}
                            <input type="time" name={`${day}_${end}`} className={inputClass + ' mt-1'} required value={hours[end]} onChange={event => setDay(day, { ...hours, [end]: event.target.value })} /></label>)}</div>}
                    </li>; })}</ul>
                </Card>
            </div>
            <button data-save disabled={form.processing} className={buttonClass + bigClass + ' mt-5 lg:w-auto lg:min-w-64'}>{t(form.processing ? 'authui.working' : 'catalogui.save')}</button>
        </form>
    </SettingsShell>;
}
