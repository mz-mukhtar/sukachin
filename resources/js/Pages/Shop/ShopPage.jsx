import { Link, useForm } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../Components/AccountLayout';
import Switch from '../../Components/Switch';
import { buttonClass, inputClass, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

const USUAL = { from: '08:00', to: '20:00' };

/** "Shop page and hours": what buyers see, and which days and times the shop is open. */
export default function ShopPage({ shop, days, contactConfirmed, canPublish, action, publicUrl }) {
    const { t } = useTranslation();
    const form = useForm({
        from: 'page', name: shop.name ?? '', phone: shop.phone ?? '', address: shop.address ?? '',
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
    const field = (name, label, props = {}) => <label className="block font-bold">{t(label)}
        <input name={name} className={inputClass + ' mt-1 font-normal'} value={form.data[name]} onChange={event => form.setData(name, event.target.value)} {...props} />
        {form.errors[name] && <span role="alert" className="text-sm font-normal text-red-700">{t('adminui.invalid_input')}</span>}</label>;

    return <AccountLayout title="buy.shop_page">
        <form onSubmit={submit} className="space-y-4">
            {Object.keys(form.errors).length > 0 && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{t('adminui.invalid_input')}</p>}
            {canPublish && <><Switch name="show" label={t('buy.show_shop')} checked={form.data.is_public_in_directory} onChange={on => form.setData('is_public_in_directory', on)} />
                <p className="-mt-3 text-sm text-muted">{t(form.data.is_public_in_directory ? 'buy.shown' : 'buy.hidden')}</p></>}
            {field('name', 'adminui.shop_name', { maxLength: 150, required: true })}
            {field('phone', 'adminui.phone', { type: 'tel', maxLength: 40 })}
            {canPublish && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="confirm_public_contact" checked={form.data.confirm_public_contact} onChange={event => form.setData('confirm_public_contact', event.target.checked)} />{t('buy.buyers_call')}</label>}
            {field('address', 'buy.where', { maxLength: 500 })}
            <fieldset><legend className="text-lg font-extrabold">{t('buy.when_open')}</legend>
                <button type="button" data-same className={quietClass + ' mt-1'} onClick={same}>{t('buy.same_every_day')}</button>
                {!hasHours && shop.working_hours && <p className="mt-2 text-sm text-muted">{t('buy.old_hours')} {Object.entries(shop.working_hours).filter(([, value]) => value).map(([day, value]) => day + ' ' + value).join(', ')}</p>}
                <ul className="mt-2 divide-y divide-line">{days.map(day => { const hours = form.data.open_times[day]; return <li key={day} data-day={day} className="py-2">
                    <Switch name={'open_' + day} label={<span>{t('adminui.' + day)}<span className="ml-2 text-sm font-normal text-muted">{hasHours ? (hours ? hours.from + ' – ' + hours.to : t('buy.closed_day')) : ''}</span></span>}
                        checked={hasHours && !!hours} onChange={on => setDay(day, on ? { ...USUAL } : null)} />
                    {hasHours && hours && <div className="flex gap-2">{['from', 'to'].map(end => <label key={end} className="flex-1 text-sm">{t('buy.' + end)}
                        <input type="time" name={`${day}_${end}`} className={inputClass} required value={hours[end]} onChange={event => setDay(day, { ...hours, [end]: event.target.value })} /></label>)}</div>}
                </li>; })}</ul>
            </fieldset>
            <button data-save disabled={form.processing} className={buttonClass + ' min-h-15 w-full text-xl'}>{t(form.processing ? 'authui.working' : 'catalogui.save')}</button>
            {publicUrl && <Link className={quietClass + ' w-full'} href={publicUrl}>{t('buy.see_as_buyer')}</Link>}
        </form>
    </AccountLayout>;
}
