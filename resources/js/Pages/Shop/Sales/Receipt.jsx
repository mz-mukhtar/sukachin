import { shown } from '../../../dates';
import { Link } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import PaymentPhoto from '../../../Components/PaymentPhoto';
import { money, uploadPhoto } from '../../../Components/Retail';
import { quietClass, sellClass } from '../../../Components/ui';
import { group, unitName } from '../../../format';
import { useTranslation } from '../../../hooks/useTranslation';
import { trimQuantity } from '../../../quantity';

const rule = 'border-t-2 border-dashed border-stone-400';
const Line = ({ label, value, className = '' }) => <p className={'flex justify-between gap-3 ' + className}><span className="min-w-0 wrap-anywhere">{label}</span><span className="shrink-0 whitespace-nowrap">{value}</span></p>;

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

    return <AccountLayout title="retail.receipt">
        <style media="print">{'body * {visibility:hidden} #cash-receipt, #cash-receipt * {visibility:visible} #cash-receipt {position:absolute;inset:0 auto auto 0;width:100%;border:0}'}</style>
        <div className="space-y-4">
            {new URLSearchParams(location.search).has('replayed') && <p role="status">{t('retail.replayed')}</p>}
            <article id="cash-receipt" className="space-y-3 rounded-2xl border border-line bg-white p-4 wrap-anywhere">
                <div className="text-center"><h2 className="text-2xl font-extrabold">{shop.name}</h2>{shop.address && <p>{shop.address}</p>}{shop.phone && <p>{shop.phone}</p>}</div>
                <div className={rule + ' border-b-2 py-2 text-[15px]'}><Line label={shown(sale.time)} value={<strong>{sale.number}</strong>} /><p>{t('sell.sold_by', { name: sale.seller })}</p>
                    {offline && <p data-offline-times>{t('pay.temporary_number', { number: offline.reference })}<br />{t('pay.sold_and_sent', { sold: shown(offline.sold), sent: shown(offline.sent) })}</p>}</div>
                {rows.map(([label, value], index) => <Line key={index} label={label} value={value} />)}
                <div className={rule + ' space-y-1 pt-2'}>{sums.map(row => <Line key={row[0]} label={row[0]} value={row[1]} className={row === total ? 'text-2xl font-extrabold' : ''} />)}
                    {paid.map(([label, value]) => <Line key={label} label={label} value={value} />)}</div>
                <p className="pt-2 text-center">{t('sell.thanks')}</p><p className="text-center text-[15px] text-muted">{t('sell.not_tax')}</p>
            </article>
            <div className="grid grid-cols-2 gap-2">
                <button type="button" data-print className={quietClass + (canShare || canCopy ? '' : ' col-span-2')} onClick={() => window.print()}>{t('sell.print')}</button>
                {(canShare || canCopy) && <button type="button" data-share className={sellClass} onClick={share}>{t(canShare ? 'sell.share' : 'sell.copy')}</button>}
            </div>
            {!cash && <div data-photo={photo} className="space-y-2 rounded-2xl border border-line p-3">
                <p className="font-bold">{t('pay.photo')}: {t(photo === 'saved' ? 'pay.saved' : 'pay.no_photo')}</p>
                {photo === 'failed' && <p role="alert" className="font-bold text-red-800">{t('pay.photo_not_saved')}</p>}
                {canAddPhoto && <PaymentPhoto photo={null} onPick={add} />}
            </div>}
            {copied && <p role="status" className="text-center font-semibold text-brand">{t('sell.copied')}</p>}
            {canReturn && <Link className={quietClass + ' w-full'} href={'/shop/returns?reference=' + encodeURIComponent(sale.reference_no)}>{t('sell.refund')}</Link>}
            <nav className="flex flex-wrap gap-2">{canHistory !== false && <Link className={quietClass} href="/shop/sales/history">{t('sell.past')}</Link>}<Link className={quietClass} href="/shop/sales">{t('sell.title')}</Link>{children}</nav>
        </div>
    </AccountLayout>;
}
