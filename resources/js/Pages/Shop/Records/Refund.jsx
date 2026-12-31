import AccountLayout from '../../../Components/AccountLayout';
import { money } from '../../../Components/Retail';
import { Card, Etb, Pairs } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export default function Refund({ reference, refund, tax, posted }) {
    const { t } = useTranslation();

    return <AccountLayout title="retail.event_refund"><Card><h2 className="text-xl font-bold wrap-anywhere">{reference}</h2>
        <Pairs className="mt-2" rows={[[t('retail.refunds'), <Etb className="text-xl">{money(refund)}</Etb>], [t('retail.tax'), <Etb>{money(tax)}</Etb>]]} />
        <p className="mt-2 text-sm text-muted">{posted} UTC</p></Card></AccountLayout>;
}
