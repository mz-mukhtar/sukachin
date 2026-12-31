import AccountLayout from '../../Components/AccountLayout';
import { PlanReadiness } from '../../Components/Administration';
import { Card, Etb, Pairs } from '../../Components/ui';
import { group } from '../../format';
import { useTranslation } from '../../hooks/useTranslation';

export default function Plans({ plans }) {
    const { t } = useTranslation();

    return <AccountLayout title="work.plans" wide><PlanReadiness plans={plans} /><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{plans.map(p =>
        <Card key={p.id} className="sm:p-7"><h2 className="text-xl font-bold">{p.name}</h2><p className="mt-2 flex flex-wrap items-baseline gap-x-2"><Etb className="text-5xl leading-none">{group(p.price_monthly).replace(/\.00$/, '')}</Etb><span className="text-muted">{t('home.month')}</span></p>
            <Pairs className="mt-4" rows={[[t('adminui.staff_slots'), group(p.max_users)], [t('catalogui.products'), group(p.max_products)]]} /></Card>)}</div></AccountLayout>;
}
