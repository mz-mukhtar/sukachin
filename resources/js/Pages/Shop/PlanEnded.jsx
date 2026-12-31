import { Link, usePage } from '@inertiajs/react';
import AccountLayout, { PlanEndedSteps } from '../../Components/AccountLayout';
import { quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

export default function PlanEnded() {
    const { t } = useTranslation();
    const { planEnded } = usePage().props;

    return <AccountLayout title="buy.plan_ended">
        <div data-plan-ended-screen className="space-y-3">
            <PlanEndedSteps />
            {planEnded?.owner && <Link className={quietClass + ' w-full'} href="/shop">{t('owner.home')}</Link>}
        </div>
    </AccountLayout>;
}
