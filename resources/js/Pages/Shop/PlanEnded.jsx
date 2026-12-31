import { Link, usePage } from '@inertiajs/react';
import AccountLayout, { PlanEndedSteps } from '../../Components/AccountLayout';
import { Card, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

export default function PlanEnded() {
    const { t } = useTranslation();
    const { planEnded } = usePage().props;

    return <AccountLayout title="buy.plan_ended">
        <Card data-plan-ended-screen className="space-y-4 text-lg">
            <PlanEndedSteps />
            {planEnded?.owner && <Link className={quietClass + ' w-full'} href="/shop">{t('owner.home')}</Link>}
        </Card>
    </AccountLayout>;
}
