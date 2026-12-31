import { Field } from './AccountLayout';
import { Errors, Password, useAdminForm } from './Administration';
import { buttonClass, Chip, quietClass } from './ui';
import { useTranslation } from '../hooks/useTranslation';
import { birr } from '../format';
import { day } from '../dates';
import { stateStyle } from '../Pages/Platform/Shops';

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
    const chips = (items, chosen, label, pick) => <div className="mt-1 grid gap-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>{items.map(item =>
        <Chip key={item} data-choice={item} pressed={chosen === item} className="min-h-12 !rounded-[14px] !px-1" onClick={() => pick(item)}>{label(item)}</Chip>)}</div>;
    const short = plan && (billing.people > plan.max_users || billing.products > plan.max_products);

    return <div className="space-y-4">
        <section data-state={billing.state} className={'rounded-2xl p-4 ' + stateStyle(billing.state)}>
            <p className="text-2xl font-extrabold">{t('adminui.state_' + billing.state)}</p>
            <p>{billing.ends ? t(billing.state === 'ended' ? 'adminui.ended_on' : billing.free ? 'adminui.free_until' : 'adminui.ends_on', { date: day(billing.ends) }) : t('adminui.no_end')}</p>
            {billing.state === 'ended' && <p>{t('adminui.ended_means')}</p>}
        </section>
        {plans.length > 0 && <form onSubmit={submit} className="space-y-3">
            <Errors form={form} />
            <fieldset><legend className="font-extrabold">{t('adminui.paid_for')}</legend>{chips([1, 3, 12], form.data.months, months => t('adminui.months_' + months), months => choose({ months }))}</fieldset>
            <fieldset><legend className="font-bold">{t('adminui.plan')}</legend>{chips(plans.map(item => item.id), form.data.plan_id, id => plans.find(item => item.id === id).name, plan_id => choose({ plan_id }))}
                {(billing.keeps || short) && <p className="mt-1 text-sm text-muted">{t('adminui.shop_has', { people: billing.people, products: billing.products })}{billing.keeps && ' ' + t('adminui.keeps_more', { people: billing.keeps.max_users, products: billing.keeps.max_products })}</p>}</fieldset>
            <Field name="amount" label="adminui.amount" inputMode="decimal" required value={form.data.amount} error={form.errors.amount} onChange={event => form.setData('amount', event.target.value)} />
            <fieldset><legend className="font-bold">{t('adminui.paid_by')}</legend>{chips(METHODS, form.data.method, method => t('pay.' + method), method => form.setData('method', method))}</fieldset>
            <Field name="note" label="adminui.note" maxLength={200} value={form.data.note} onChange={event => form.setData('note', event.target.value)} />
            {ends && <p className="font-bold">{t('adminui.new_end', { date: day(ends) })}</p>}
            {billing.noEnd && <label className="flex gap-3 rounded-xl bg-amber-100 p-3 font-semibold"><input type="checkbox" name="confirm_first_end" checked={form.data.confirm_first_end} onChange={event => form.setData('confirm_first_end', event.target.checked)} />{t('adminui.confirm_first_end')}</label>}
            <Password form={form} />
            <button data-pay disabled={form.processing || (billing.noEnd && !form.data.confirm_first_end)} className={buttonClass + ' min-h-15 w-full text-xl'}>{t(form.processing ? 'authui.working' : 'adminui.save_payment')}</button>
        </form>}
        <section><h3 className="font-extrabold">{t('adminui.payments')}</h3>
            {billing.payments.length ? <ul className="divide-y divide-line">{billing.payments.map((row, index) => <li key={index} className="flex items-start justify-between gap-3 py-2">
                <span className="min-w-0 wrap-anywhere"><span className="block font-bold">{row.kind === 'free' ? t('adminui.free_month') : t('adminui.months_' + row.months) + ' · ' + row.plan + ' · ' + t('pay.' + row.method)}</span>
                    <span className="block text-sm text-muted">{day(row.at)} → {day(row.ends)}{row.note && ' · ' + row.note}</span></span>
                <strong className="shrink-0">{birr((row.amount_minor / 100).toFixed(2))} ETB</strong></li>)}</ul> : <p className="text-muted">{t('adminui.no_payments')}</p>}
        </section>
        {ownerPhone && <a className={quietClass + ' w-full'} href={'tel:' + ownerPhone}>{t('adminui.call_owner')}</a>}
    </div>;
}
