import { Field } from './AccountLayout';
import { Errors, Password, useAdminForm } from './Administration';
import { bigClass, buttonClass, Card, Chip, Etb, Icon, Notice, Panel, quietClass, tones } from './ui';
import { useTranslation } from '../hooks/useTranslation';
import { birr } from '../format';
import { day } from '../dates';
import { stateTone } from '../Pages/Platform/Shops';

const METHODS = ['telebirr', 'bank', 'cash'];

/** Where one shop stands, the payment the owner just made, and what was paid before. */
export default function ShopPayments({ billing, plans, planId, ownerPhone }) {
    const { t } = useTranslation();
    const first = plans.find(plan => plan.id === planId) ?? plans[0];
    const price = (plan, months) => String(Number(plan?.price_monthly ?? 0) * months);
    const form = useAdminForm({ operation_key: billing.operationKey, plan_id: first?.id ?? '', months: 1, amount: price(first, 1), method: 'telebirr', note: '', confirm_first_end: false });
    const plan = plans.find(item => item.id === form.data.plan_id);
    const ends = billing.lengths.find(length => length.months === form.data.months)?.ends;
    const choose = changes => form.setData(data => ({ ...data, ...changes, amount: price(plans.find(item => item.id === (changes.plan_id ?? data.plan_id)), changes.months ?? data.months) }));
    function submit(event) {
        event.preventDefault();
        if (form.processing) return;
        form.post(billing.payUrl, { preserveScroll: true, onSuccess: page => form.setData({ ...form.data, operation_key: page.props.billing.operationKey, current_password: '', note: '', confirm_first_end: false }), onFinish: () => form.reset('current_password') });
    }
    const chips = (items, chosen, label, pick) => <div className="mt-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>{items.map(item =>
        <Chip key={item} data-choice={item} pressed={chosen === item} className="min-h-13! rounded-tile! px-1! whitespace-normal!" onClick={() => pick(item)}>{label(item)}</Chip>)}</div>;
    const short = plan && (billing.people > plan.max_users || billing.products > plan.max_products);

    const word = 'text-[0.9375rem] font-semibold';

    return <>
        <section data-state={billing.state} className={'rounded-panel p-5 ' + tones[stateTone(billing.state)]}>
            <p className="text-3xl leading-tight font-bold">{t('adminui.state_' + billing.state)}</p>
            <p className="mt-1">{billing.ends ? t(billing.state === 'ended' ? 'adminui.ended_on' : billing.free ? 'adminui.free_until' : 'adminui.ends_on', { date: day(billing.ends) }) : t('adminui.no_end')}</p>
            {billing.state === 'ended' && <p>{t('adminui.ended_means')}</p>}
        </section>
        {plans.length > 0 && <Card><form onSubmit={submit} className="space-y-5">
            <Errors form={form} />
            <fieldset><legend className="text-lg font-bold">{t('adminui.paid_for')}</legend>{chips([1, 3, 12], form.data.months, months => t('adminui.months_' + months), months => choose({ months }))}</fieldset>
            <fieldset><legend className={word}>{t('adminui.plan')}</legend>{chips(plans.map(item => item.id), form.data.plan_id, id => plans.find(item => item.id === id).name, plan_id => choose({ plan_id }))}
                {(billing.keeps || short) && <p className="mt-2 text-sm text-muted">{t('adminui.shop_has', { people: billing.people, products: billing.products })}{billing.keeps && ' ' + t('adminui.keeps_more', { people: billing.keeps.max_users, products: billing.keeps.max_products })}</p>}</fieldset>
            <Field name="amount" label="adminui.amount" inputMode="decimal" required value={form.data.amount} error={form.errors.amount} onChange={event => form.setData('amount', event.target.value)} />
            <fieldset><legend className={word}>{t('adminui.paid_by')}</legend>{chips(METHODS, form.data.method, method => t('pay.' + method), method => form.setData('method', method))}</fieldset>
            <Field name="note" label="adminui.note" maxLength={200} value={form.data.note} onChange={event => form.setData('note', event.target.value)} />
            {ends && <Notice as="p" tone="good" className="font-semibold">{t('adminui.new_end', { date: day(ends) })}</Notice>}
            {billing.noEnd && <label className="flex gap-3 rounded-tile bg-sun-soft p-4 font-medium"><input type="checkbox" name="confirm_first_end" checked={form.data.confirm_first_end} onChange={event => form.setData('confirm_first_end', event.target.checked)} />{t('adminui.confirm_first_end')}</label>}
            <Password form={form} />
            <button data-pay disabled={form.processing || (billing.noEnd && !form.data.confirm_first_end)} className={buttonClass + bigClass}>{t(form.processing ? 'authui.working' : 'adminui.save_payment')}</button>
        </form></Card>}
        <Panel title={t('adminui.payments')}>
            {billing.payments.length ? <ul className="divide-y divide-line">{billing.payments.map((row, index) => <li key={index} className="flex items-start justify-between gap-3 py-2.5">
                <span className="min-w-0 wrap-anywhere"><span className="block font-semibold">{row.kind === 'free' ? t('adminui.free_month') : t('adminui.months_' + row.months) + ', ' + row.plan + ', ' + t('pay.' + row.method)}</span>
                    <span className="block text-sm text-muted">{day(row.at)} – {day(row.ends)}{row.note && '. ' + row.note}</span></span>
                <Etb className="text-xl">{birr((row.amount_minor / 100).toFixed(2))}</Etb></li>)}</ul> : <p className="text-muted">{t('adminui.no_payments')}</p>}
        </Panel>
        {ownerPhone && <a className={quietClass + ' w-full'} href={'tel:' + ownerPhone}><Icon name="phone" size={19} />{t('adminui.call_owner')}</a>}
    </>;
}
