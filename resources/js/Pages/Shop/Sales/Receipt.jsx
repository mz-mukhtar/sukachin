import { shown } from '../../../dates';
import { Link } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import PaymentPhoto from '../../../Components/PaymentPhoto';
import { money, uploadPhoto } from '../../../Components/Retail';
import { buttonClass, Card, Icon, linkClass, Notice, quietClass } from '../../../Components/ui';
import { group, unitName } from '../../../format';
import { useTranslation } from '../../../hooks/useTranslation';
import { trimQuantity } from '../../../quantity';

const rule = 'border-t-2 border-dashed border-edge';
const Line = ({ label, value, className = '' }) => <p className={'flex justify-between gap-3 ' + className}><span className="min-w-0 wrap-anywhere">{label}</span><span className="num shrink-0 font-semibold whitespace-nowrap">{value}</span></p>;

export default function Receipt({ shop, sale, lines, payment, offline, canReturn, canHistory, canAddPhoto, hasPhoto, children }) {
    const { t } = useTranslation();
    const [copied, setCopied] = useState(false);
    const [photo, setPhoto] = useState(hasPhoto ? 'saved' : 'none');
    async function add(file) {
        if (!file) return;
        try { await uploadPhoto(sale.id, file, crypto.randomUUID()); setPhoto('saved'); }
        catch { setPhoto('failed'); }
    }
    const cash = payment.method === 'cash';
    const etb = minor => money(minor) + ' ETB';
    const quantity = line => group(trimQuantity((Number(line.qty_milli) / 1000).toFixed(3))) + ' ' + unitName(t, line.unit_snapshot);
    const tax = sale.tax_amount_minor > 0 && t(sale.tax_inclusive ? 'sell.tax_included' : 'sell.tax_added', { rate: sale.tax_rate });
    // With tax added on top, the lines are shown before tax so that they add up to the subtotal.
    const onTop = tax && !sale.tax_inclusive;
    const rows = lines.map(line => [`${line.description}, ${quantity(line)} × ${money(line.unit_price_minor)}`, money(onTop ? line.net_minor : line.line_total_minor)]);
    const total = [t('sell.total'), etb(sale.total_minor)];
    const taxed = tax && [tax, etb(sale.tax_amount_minor)];
    const sums = onTop ? [[t('sell.subtotal'), etb(sale.subtotal_minor)], taxed, total] : [total, taxed].filter(Boolean);
    const paid = [...(cash ? [[t('sell.cash'), etb(payment.tender_minor)], [t('sell.change_label'), etb(payment.change_minor)]] : [[t('sell.paid_with'), t('pay.' + payment.method)]]),
        ...(sale.refunded_minor > 0 ? [[t('sell.given_back'), etb(sale.refunded_minor)]] : []),
        ...(payment.outcome === 'returned' || payment.outcome === 'lost' ? [[t('pay.note'), t('pay.outcome_' + payment.outcome)]] : [])];
    // The same receipt as plain text, for the phone's share sheet.
    const text = [shop.name, shop.address, shop.phone, `${shown(sale.time)} · ${sale.number}`, t('sell.sold_by', { name: sale.seller }), '',
        ...rows.map(row => row.join('  ')), '', ...sums.map(row => row.join(': ')),
        ...paid.map(row => row.join(': ')), '', t('sell.thanks'), t('sell.not_tax')].filter(line => line === '' || line).join('\n');
    // A button is only shown when this phone can actually do what it says.
    const canShare = !!navigator.share;
    const canCopy = !canShare && !!navigator.clipboard;
    async function share() {
        try {
            if (canShare) await navigator.share({ title: `${shop.name} · ${sale.number}`, text });
            else { await navigator.clipboard.writeText(text); setCopied(true); }
        } catch { /* The person closed the share sheet. */ }
    }

    return <AccountLayout title="retail.receipt" back={canHistory !== false ? '/shop/sales/history' : '/shop/sales'} wide>
        <style media="print">{'body * {visibility:hidden} #cash-receipt, #cash-receipt * {visibility:visible} #cash-receipt {position:absolute;inset:0 auto auto 0;width:100%;border:0;filter:none}'}</style>
        <div className="mx-auto grid max-w-4xl items-start gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-10">
            <div className="drop-shadow-[0_6px_18px_rgb(10_59_44/0.13)]">
                {new URLSearchParams(location.search).has('replayed') && <Notice as="p" role="status" className="mb-4">{t('retail.replayed')}</Notice>}
                <article id="cash-receipt" className="torn bg-white wrap-anywhere">
                    <div className="space-y-3 px-5 pt-5 sm:px-6">
                        <div className="text-center"><h2 className="text-2xl leading-tight font-bold">{shop.name}</h2>{shop.address && <p className="mt-1 text-[0.9375rem]">{shop.address}</p>}{shop.phone && <p className="text-[0.9375rem]">{shop.phone}</p>}</div>
                        <div className={rule + ' border-b-2 py-2.5 text-[0.9375rem]'}><Line label={shown(sale.time)} value={<strong>{sale.number}</strong>} /><p>{t('sell.sold_by', { name: sale.seller })}</p>
                            {offline && <p data-offline-times>{t('pay.temporary_number', { number: offline.reference })}<br />{t('pay.sold_and_sent', { sold: shown(offline.sold), sent: shown(offline.sent) })}</p>}</div>
                        {rows.map(([label, value], index) => <Line key={index} label={label} value={value} />)}
                        <div className={rule + ' space-y-1.5 pt-3'}>{sums.map(row => <Line key={row[0]} label={row[0]} value={row[1]} className={row === total ? 'items-baseline text-2xl font-bold [&>span:last-child]:text-3xl' : ''} />)}
                            {paid.map(([label, value]) => <Line key={label} label={label} value={value} />)}</div>
                        <p className="pt-3 text-center font-medium">{t('sell.thanks')}</p><p className="text-center text-sm text-muted">{t('sell.not_tax')}</p>
                    </div>
                </article>
            </div>
            <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                    {(canShare || canCopy) && <button type="button" data-share className={buttonClass + ' min-h-14'} onClick={share}><Icon name={canShare ? 'share' : 'copy'} size={20} />{t(canShare ? 'sell.share' : 'sell.copy')}</button>}
                    <button type="button" data-print className={quietClass + ' min-h-14' + (canShare || canCopy ? '' : ' col-span-2')} onClick={() => window.print()}><Icon name="print" size={20} />{t('sell.print')}</button>
                </div>
                {copied && <Notice as="p" tone="good" role="status" className="font-medium">{t('sell.copied')}</Notice>}
                {!cash && <Card data-photo={photo} className="space-y-3">
                    <p className="font-semibold">{t('pay.photo')}: {t(photo === 'saved' ? 'pay.saved' : 'pay.no_photo')}</p>
                    {photo === 'failed' && <Notice as="p" tone="bad" role="alert" className="font-semibold">{t('pay.photo_not_saved')}</Notice>}
                    {canAddPhoto && <PaymentPhoto photo={null} onPick={add} />}
                </Card>}
                {canReturn && <Link className={quietClass + ' w-full'} href={'/shop/returns?reference=' + encodeURIComponent(sale.reference_no)}><Icon name="undo" size={20} />{t('sell.refund')}</Link>}
                <nav className="flex flex-wrap gap-x-5 gap-y-1">{canHistory !== false && <Link className={linkClass} href="/shop/sales/history">{t('sell.past')}</Link>}<Link className={linkClass} href="/shop/sales">{t('sell.title')}</Link>{children}</nav>
            </div>
        </div>
    </AccountLayout>;
}
