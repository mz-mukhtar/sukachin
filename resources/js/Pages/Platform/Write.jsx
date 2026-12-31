import { Link } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../Components/AccountLayout';
import { Errors, Password, useAdminForm } from '../../Components/Administration';
import { buttonClass, Chip, inputClass, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { day } from '../../dates';

export default function Write({ counts, shops, shop, action, sent }) {
    const { t } = useTranslation();
    const form = useAdminForm({ audience: shop ? 'one' : 'all', tenant_id: shop ?? '', title: '', body: '', by_email: true, by_phone: false });
    const [look, setLook] = useState(false);
    const set = changes => form.setData(data => ({ ...data, ...changes }));
    const chosen = shops.find(item => item.id === Number(form.data.tenant_id));
    const count = counts[form.data.audience];
    const ready = form.data.title.trim() && form.data.body.trim() && (form.data.by_email || form.data.by_phone) && (form.data.audience !== 'one' || chosen);
    const how = [form.data.by_email && t('msg.email'), form.data.by_phone && t('msg.phone')].filter(Boolean).join(' + ');
    const submit = event => {
        event.preventDefault();
        if (!form.processing) form.post(action, { onError: () => setLook(true), onFinish: () => form.reset('current_password') });
    };
    const chips = (values, on, label, pick) => <div className="mt-1 grid grid-cols-2 gap-2">{values.map(value => <Chip key={value} data-choice={value} pressed={on(value)} className="min-h-12 !rounded-[14px]" onClick={() => pick(value)}>{label(value)}</Chip>)}</div>;

    return <AccountLayout title="msg.write">
        <form onSubmit={submit} className="space-y-4">
            <Errors form={form} />
            {Object.values(form.errors).some(error => String(error).startsWith('msg.')) && <p role="alert" className="text-red-700">{t(Object.values(form.errors).find(error => String(error).startsWith('msg.')))}</p>}
            {!look ? <>
                <fieldset><legend className="font-extrabold">{t('msg.who')}</legend>{chips(['all', 'free', 'ending', 'one'], value => form.data.audience === value, value => t('msg.to_' + value), audience => set({ audience }))}</fieldset>
                {form.data.audience === 'one' && <label className="block font-bold">{t('msg.which_shop')}<select className={inputClass + ' mt-1'} name="tenant_id" value={form.data.tenant_id} onChange={event => set({ tenant_id: event.target.value })}>
                    <option value="" />{shops.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
                <fieldset><legend className="font-extrabold">{t('msg.ready_words')}</legend>{chips(['news', 'pay', 'empty'], () => false, value => t('msg.ready_' + value),
                    value => set({ title: value === 'empty' ? '' : t('msg.ready_' + value + '_title'), body: value === 'empty' ? '' : t('msg.ready_' + value + '_body') }))}</fieldset>
                <label className="block font-bold">{t('msg.message_title')}<input name="title" maxLength={150} className={inputClass + ' mt-1 font-normal'} value={form.data.title} onChange={event => set({ title: event.target.value })} /></label>
                <label className="block font-bold">{t('msg.message')}<textarea name="body" rows={5} maxLength={2000} className={inputClass + ' mt-1 font-normal'} value={form.data.body} onChange={event => set({ body: event.target.value })} /></label>
                <fieldset><legend className="font-extrabold">{t('msg.send_by')}</legend>{chips(['by_email', 'by_phone'], value => form.data[value], value => t(value === 'by_email' ? 'msg.email' : 'msg.phone'), value => set({ [value]: !form.data[value] }))}</fieldset>
                <button type="button" data-look className={buttonClass + ' min-h-15 w-full text-xl'} disabled={!ready} onClick={() => setLook(true)}>{t('msg.look')}</button>
                {sent.length > 0 && <section><h2 className="font-extrabold">{t('msg.sent_before')}</h2><ul className="divide-y divide-line">{sent.map(item => <li key={item.id}><Link className="flex min-h-12 justify-between gap-2 py-2" href={item.url}><span className="wrap-anywhere underline">{item.title}</span><span className="shrink-0 text-muted">{day(item.at)}</span></Link></li>)}</ul></section>}
            </> : <>
                <h2 className="text-2xl font-extrabold">{t('msg.is_right')}</h2>
                <p className="font-bold">{form.data.audience === 'one' ? t('msg.one_gets', { shop: chosen?.name ?? '' }) : t('msg.owners_get', { n: count })} · {how}</p>
                <div data-preview className="space-y-2 rounded-2xl bg-soft p-4 wrap-anywhere"><p className="font-extrabold">{form.data.title}</p><p>Hello {form.data.audience === 'one' ? chosen?.name : 'Selam'},</p><p className="whitespace-pre-line">{form.data.body}</p><p>EthioNext Shop</p></div>
                <p className="text-sm text-muted">{t('msg.private')}</p>
                <Password form={form} />
                <button data-send disabled={form.processing || (form.data.audience !== 'one' && !count)} className={buttonClass + ' min-h-15 w-full text-xl'}>{t(form.processing ? 'authui.working' : 'msg.send')}</button>
                <button type="button" className={quietClass + ' w-full'} onClick={() => setLook(false)}>{t('msg.change')}</button>
            </>}
        </form>
    </AccountLayout>;
}
