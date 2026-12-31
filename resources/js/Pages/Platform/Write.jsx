import { BRAND } from '../../brand';
import { Link } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../Components/AccountLayout';
import { Errors, Password, useAdminForm } from '../../Components/Administration';
import { bigClass, buttonClass, Card, Chip, inputClass, Panel, quietClass } from '../../Components/ui';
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
    const chips = (values, on, label, pick, columns = 'grid-cols-2') => <div className={'mt-2 grid gap-2 ' + columns}>{values.map(value => <Chip key={value} data-choice={value} pressed={on(value)} className="min-h-13! rounded-tile! px-2! whitespace-normal!" onClick={() => pick(value)}>{label(value)}</Chip>)}</div>;
    const word = 'block text-[0.9375rem] font-semibold';
    /** What the owner will read, drawn as it is written. */
    const letter = <div data-preview={look ? true : undefined} className="overflow-hidden rounded-panel bg-white shadow-card wrap-anywhere"><div className="space-y-3 p-5"><p className="text-xl font-bold">{form.data.title || '…'}</p><p>Hello {form.data.audience === 'one' ? chosen?.name : 'Selam'},</p><p className="whitespace-pre-line">{form.data.body || '…'}</p><p className="text-muted">{BRAND}</p></div></div>;

    return <AccountLayout title="msg.write" wide={!look}>
        <form onSubmit={submit} className={look ? 'space-y-5' : 'grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-8'}>
            <div className="min-w-0 space-y-5 empty:hidden">
                <Errors form={form} />
                {Object.values(form.errors).some(error => String(error).startsWith('msg.')) && <p role="alert" className="font-medium text-berbere">{t(Object.values(form.errors).find(error => String(error).startsWith('msg.')))}</p>}
                {!look ? <Card className="space-y-6">
                    <fieldset><legend className={word}>{t('msg.who')}</legend>{chips(['all', 'free', 'ending', 'one'], value => form.data.audience === value, value => t('msg.to_' + value), audience => set({ audience }), 'grid-cols-2 sm:grid-cols-4')}</fieldset>
                    {form.data.audience === 'one' && <label className={word}>{t('msg.which_shop')}<select className={inputClass + ' mt-1.5 font-normal'} name="tenant_id" value={form.data.tenant_id} onChange={event => set({ tenant_id: event.target.value })}>
                        <option value="" />{shops.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
                    <fieldset><legend className={word}>{t('msg.ready_words')}</legend>{chips(['news', 'pay', 'empty'], () => false, value => t('msg.ready_' + value),
                        value => set({ title: value === 'empty' ? '' : t('msg.ready_' + value + '_title'), body: value === 'empty' ? '' : t('msg.ready_' + value + '_body') }), 'grid-cols-3')}</fieldset>
                    <label className={word}>{t('msg.message_title')}<input name="title" maxLength={150} className={inputClass + ' mt-1.5 font-normal'} value={form.data.title} onChange={event => set({ title: event.target.value })} /></label>
                    <label className={word}>{t('msg.message')}<textarea name="body" rows={6} maxLength={2000} className={inputClass + ' mt-1.5 font-normal'} value={form.data.body} onChange={event => set({ body: event.target.value })} /></label>
                    <fieldset><legend className={word}>{t('msg.send_by')}</legend>{chips(['by_email', 'by_phone'], value => form.data[value], value => t(value === 'by_email' ? 'msg.email' : 'msg.phone'), value => set({ [value]: !form.data[value] }))}</fieldset>
                    <button type="button" data-look className={buttonClass + bigClass} disabled={!ready} onClick={() => setLook(true)}>{t('msg.look')}</button>
                </Card> : <>
                    <div><h2 className="text-2xl font-bold">{t('msg.is_right')}</h2>
                        <p className="mt-1 text-lg">{form.data.audience === 'one' ? t('msg.one_gets', { shop: chosen?.name ?? '' }) : t('msg.owners_get', { n: count })} ({how})</p></div>
                    {letter}
                    <p className="text-[0.9375rem] text-muted">{t('msg.private')}</p>
                    <Card className="space-y-4"><Password form={form} />
                        <button data-send disabled={form.processing || (form.data.audience !== 'one' && !count)} className={buttonClass + bigClass}>{t(form.processing ? 'authui.working' : 'msg.send')}</button>
                        <button type="button" className={quietClass + ' w-full'} onClick={() => setLook(false)}>{t('msg.change')}</button></Card>
                </>}
            </div>
            {!look && <div className="space-y-5 lg:sticky lg:top-24">{(form.data.title || form.data.body) && <div aria-hidden="true" className="max-lg:hidden">{letter}</div>}
                {sent.length > 0 && <Panel title={t('msg.sent_before')}><ul className="divide-y divide-line">{sent.map(item => <li key={item.id}><Link className="flex min-h-12 items-center justify-between gap-3 py-2 hover:text-brand" href={item.url}><span className="font-medium wrap-anywhere">{item.title}</span><span className="shrink-0 text-sm text-muted">{day(item.at)}</span></Link></li>)}</ul></Panel>}</div>}
        </form>
    </AccountLayout>;
}
