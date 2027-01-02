import { shown } from '../../../dates';
import { Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import PaymentPhoto from '../../../Components/PaymentPhoto';
import Slip, { SlipRow } from '../../../Components/Slip';
import { money, uploadPhoto } from '../../../Components/Retail';
import { buttonClass, Card, Icon, linkClass, Notice, quietClass } from '../../../Components/ui';
import { group, unitName } from '../../../format';
import { useTranslation } from '../../../hooks/useTranslation';
import { trimQuantity } from '../../../quantity';

export default function Receipt({ shop, sale, lines, payment, offline, canReturn, canHistory, canAddPhoto, hasPhoto, children }) {
    const { t } = useTranslation();
    // Where the shop takes nothing back, the button is only for the owner to put a wrong sale right.
    const takesBack = usePage().props.tools?.returns !== false;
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
    const items = lines.map(line => [line.description, `${quantity(line)} × ${money(line.unit_price_minor)}`, money(onTop ? line.net_minor : line.line_total_minor)]);
    const rows = items.map(([name, each, amount]) => [`${name}, ${each}`, amount]);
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
        <div className="mx-auto grid max-w-3xl items-start gap-6 lg:grid-cols-[80mm_minmax(0,1fr)] lg:gap-10">
            <div className="mx-auto w-full max-w-[80mm] drop-shadow-[0_6px_18px_rgb(10_59_44/0.13)]">
                {new URLSearchParams(location.search).has('replayed') && <Notice as="p" role="status" className="mb-4">{t('retail.replayed')}</Notice>}
                <Slip>
                    <header className="text-center"><h2 className="text-base leading-snug font-bold">{shop.name}</h2>{shop.address && <p>{shop.address}</p>}{shop.phone && <p>{t('sell.tel')} {shop.phone}</p>}</header>
                    <hr />
                    <SlipRow label={t('sell.receipt_no')} value={<strong>{sale.number}</strong>} />
                    <SlipRow label={t('sell.date')} value={shown(sale.time)} />
                    <p>{t('sell.sold_by', { name: sale.seller })}</p>
                    {offline && <p data-offline-times>{t('pay.temporary_number', { number: offline.reference })}<br />{t('pay.sold_and_sent', { sold: shown(offline.sold), sent: shown(offline.sent) })}</p>}
                    <hr />
                    {items.map(([name, each, amount], index) => <div key={index}><p>{name}</p><SlipRow className="pl-[2ch]" label={each} value={amount} /></div>)}
                    <hr />
                    {sums.filter(row => row !== total && onTop).map(row => <SlipRow key={row[0]} label={row[0]} value={row[1]} />)}
                    <SlipRow label={total[0]} value={total[1]} className="items-baseline text-[1.0625rem] font-bold" />
                    {!onTop && taxed && <SlipRow label={taxed[0]} value={taxed[1]} />}
                    <hr className="double" />
                    {paid.map(([label, value]) => <SlipRow key={label} label={label} value={value} />)}
                    <SlipRow label={t('sell.item_count')} value={lines.length} />
                    <hr />
                    <p className="text-center font-bold">{t('sell.thanks')}</p><p className="text-center">{t('sell.not_tax')}</p>
                </Slip>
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
                {canReturn && <Link className={quietClass + ' w-full'} href={'/shop/returns?reference=' + encodeURIComponent(sale.reference_no)}><Icon name="undo" size={20} />{t(takesBack ? 'sell.refund' : 'sell.wrong_sale')}</Link>}
                <nav className="flex flex-wrap gap-x-5 gap-y-1">{canHistory !== false && <Link className={linkClass} href="/shop/sales/history">{t('sell.past')}</Link>}<Link className={linkClass} href="/shop/sales">{t('sell.title')}</Link>{children}</nav>
            </div>
        </div>
    </AccountLayout>;
}
