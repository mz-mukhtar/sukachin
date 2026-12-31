import { Link, useForm, usePage } from '@inertiajs/react';
import AccountLayout, { Field, Submit } from '../../Components/AccountLayout';
import { Errors } from '../../Components/Administration';
import { Card, inputClass, List, Notice, Panel, Row } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import shopTypeLabel from '../../shopTypes';

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const fields = [
    ['name', 'adminui.shop_name'], ['description', 'adminui.description'], ['phone', 'adminui.phone'],
    ['email', 'authui.email'], ['address', 'adminui.address'],
];
const publicationSettings = [
    ['confirm_public_contact', 'directory.confirmContact'],
    ['publish_working_hours', 'directory.publishHours'],
    ['is_public_in_directory', 'adminui.public_visibility'],
];

const rates = { none: 0, vat_15: 15, tot_2: 2, tot_10: 10 };
const word = 'block text-[0.9375rem] font-semibold [&>select]:mt-1.5 [&>select]:font-normal';

export default function Settings({ shop, action, canPublish, contactConfirmed, shopTypes, taxModes, customRate }) {
    const { t } = useTranslation();
    const staff = usePage().props.navigation.find(link => link.label === 'adminui.staff');
    const hours = Object.fromEntries(days.map((day, index) => [
        day, shop.working_hours?.[day] ?? (index < 5 ? shop.working_hours?.['Mon-Fri'] : '') ?? '',
    ]));
    const form = useForm({
        name: shop.name, description: shop.description ?? '', phone: shop.phone ?? '',
        email: shop.email ?? '', address: shop.address ?? '', working_hours: hours,
        category: shop.category ?? '', tax_mode: shop.tax_mode, tax_inclusive: !!shop.tax_inclusive,
        ...(canPublish ? {
            confirm_public_contact: contactConfirmed, publish_working_hours: !!shop.publish_working_hours,
            is_public_in_directory: shop.is_public_in_directory,
        } : {}),
    });

    const rate = form.data.tax_mode === 'custom' ? customRate : rates[form.data.tax_mode];
    const types = shop.category && !shopTypes.includes(shop.category) ? [shop.category, ...shopTypes] : shopTypes;

    function updateField(name, value) {
        if (canPublish && (name === 'email' || name === 'phone')) {
            form.setData(previous => ({ ...previous, [name]: value, confirm_public_contact: false }));
        } else {
            form.setData(name, value);
        }
    }

    const places = [['/shop/page', 'store', 'buy.shop_page', { 'data-shop-page': true }], staff && [staff.url, 'people', 'adminui.staff'], ['/shop/settings/returns', 'undo', 'retail.approval_settings']].filter(Boolean);

    return <AccountLayout title="adminui.settings" wide>
        <div className="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,42rem)] lg:gap-10">
            <Card as="nav" flush className="px-4 lg:sticky lg:top-24"><List>{places.map(([href, icon, label, marks]) => <li key={href}><Link href={href} {...marks} className="-mx-2 block rounded-control px-2 hover:bg-page"><Row icon={icon} title={t(label)} go /></Link></li>)}</List></Card>
            <form className="min-w-0 space-y-5" onSubmit={event => { event.preventDefault(); form.patch(action); }}>
                <Errors form={form} />
                <Panel id="profile" title={t('owner.profile')}><div className="space-y-5">
                    {fields.map(([name, label]) => <Field key={name} name={name} label={label} required={name === 'name'}
                        type={name === 'email' ? 'email' : 'text'} value={form.data[name]} error={form.errors[name]}
                        onChange={event => updateField(name, event.target.value)} />)}
                    <label className={word}>{t('directory.category')}
                        <select name="category" className={inputClass} value={form.data.category} onChange={event => form.setData('category', event.target.value)}>
                            <option value="">{t('catalogui.none')}</option>
                            {types.map(type => <option key={type} value={type}>{shopTypeLabel(t, type)}</option>)}
                        </select></label>
                </div></Panel>
                <Panel title={t('retail.tax')}><fieldset className="space-y-4"><legend className="sr-only">{t('retail.tax')}</legend>
                    <label className={word}>{t('adminui.tax_which')}
                        <select name="tax_mode" className={inputClass} value={form.data.tax_mode} onChange={event => form.setData('tax_mode', event.target.value)}>
                            {taxModes.map(mode => <option key={mode} value={mode}>{t(`adminui.tax_${mode}`, { rate: customRate })}</option>)}
                        </select></label>
                    {form.data.tax_mode !== 'none' && <label className="flex min-h-11 items-center gap-3">
                        <input type="checkbox" name="tax_inclusive" checked={form.data.tax_inclusive} onChange={event => form.setData('tax_inclusive', event.target.checked)} />
                        {t('adminui.tax_included')}</label>}
                    <Notice as="p" tone="info" role="note" icon={false} className="font-semibold">{t('adminui.tax_example', { pays: String(form.data.tax_inclusive || !rate ? 100 : Math.round((100 + Number(rate)) * 100) / 100) })}</Notice>
                    <p className="text-[0.9375rem] text-muted">{t('adminui.tax_help')}</p>
                </fieldset></Panel>
                {canPublish && <Card className="divide-y divide-line py-1!">{publicationSettings.map(([name, label]) => <label key={name} className="flex min-h-14 items-center gap-3.5 py-2">
                    <input type="checkbox" name={name} checked={form.data[name]} onChange={event => form.setData(name, event.target.checked)} />
                    {t(label)}
                </label>)}</Card>}
                <Submit processing={form.processing} label="adminui.save" />
            </form>
        </div>
    </AccountLayout>;
}
