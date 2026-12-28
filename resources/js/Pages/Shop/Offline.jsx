import { Link } from '@inertiajs/react';
import { useState } from 'react';
import AccountLayout from '../../Components/AccountLayout';
import BoxChoice from '../../Components/BoxChoice';
import { ActionForm, money } from '../../Components/Retail';
import { Card, quietClass } from '../../Components/ui';
import { unitName } from '../../format';
import { useTranslation } from '../../hooks/useTranslation';

function Fixers({ fixers }) {
    const { t } = useTranslation();
    const [selected, setSelected] = useState(fixers.selected);

    return <Card><h2 className="font-extrabold">{t('pay.who_fixes')}</h2>
        <ActionForm path="/shop/offline/fixers" fixed={{ staff: selected }} label="adminui.save" className="border-0! p-0!">
            {fixers.people.map(person => <label key={person.id} className="flex min-h-11 items-center gap-3"><input type="checkbox" name="fixer" value={person.id} className="size-6" checked={selected.includes(person.id)}
                onChange={event => setSelected(event.target.checked ? [...selected, person.id] : selected.filter(id => id !== person.id))} />{person.name} · {t(`adminui.role_${person.role}`)}</label>)}
            {!fixers.people.length && <p>{t('pay.no_staff_yet')}</p>}
        </ActionForm></Card>;
}

/** Sales that were sent after the internet came back, and the stock they sold that was not on record. */
function AcceptCash({ sale, boxes }) {
    const [box, setBox] = useState(boxes[0]?.id);

    return <div className="space-y-2"><BoxChoice boxes={boxes} value={box} onChange={setBox} />
        {boxes.length > 0 && <ActionForm key={box} path={'/shop/offline/' + sale + '/accept'} fixed={{ session: box }} label="pay.accept_cash" className="border-0! p-0! [&>button]:w-full" />}</div>;
}

export default function Offline({ sales, shortages, fixers, isOwner, boxes }) {
    const { t } = useTranslation();

    return <AccountLayout title="pay.late_sales"><div className="space-y-4">
        {shortages.length > 0 && <section><h2 className="mb-2 text-lg font-extrabold">{t('pay.missing_stock')}</h2>{shortages.map(item => <Card key={item.id} className="mb-2 space-y-2">
            <p data-shortage className="text-lg font-bold">{item.name}: {item.quantity} {unitName(t, item.unit)}</p><p className="text-muted">{item.sold}</p>
            {item.countUrl && <Link className={quietClass + ' w-full'} href={item.countUrl}>{t('pay.count_it')}</Link>}
            {item.canTake && <ActionForm path={'/shop/shortages/' + item.id + '/take'} label="pay.take_from_stock" className="border-0! p-0! [&>button]:w-full" />}
        </Card>)}</section>}
        {isOwner && <section><h2 className="mb-2 text-lg font-extrabold">{t('pay.sent_later')}</h2>{sales.map(sale => <Card key={sale.id} className="mb-2 space-y-1">
            <p data-late={sale.reference} className="text-lg font-bold">{money(sale.total_minor)} ETB · <Link className="underline" href={'/shop/sales/' + sale.sale}>{sale.number}</Link></p>
            <p>{sale.seller} · {sale.reference}</p>
            <p>{t('pay.sold_and_sent', { sold: sale.sold, sent: sale.sent })}</p>
            {sale.flags.map(flag => <p key={flag} data-flag={flag} className="rounded-xl bg-amber-100 p-2 font-bold">{t('pay.flag_' + flag, { expected: money(sale.expected_minor) })}</p>)}
            {sale.held_minor !== null && <AcceptCash sale={sale.id} boxes={boxes} />}
            {sale.seen ? <p className="text-muted">{t('pay.seen')}</p> : <ActionForm path={'/shop/offline/' + sale.id + '/seen'} label="pay.mark_seen" className="border-0! p-0!" />}
        </Card>)}{!sales.length && <p className="text-muted">{t('pay.none_sent_later')}</p>}</section>}
        {fixers && <Fixers fixers={fixers} />}
    </div></AccountLayout>;
}
