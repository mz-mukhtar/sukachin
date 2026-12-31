import { Link } from '@inertiajs/react';
import PublicPage from '../../Components/Public';
import { buttonClass, Card } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { group } from '../../format';

/** Only what the app really does. Longer lists would promise things a shop will not find. */
const LINES = {
    basic: ['sell', 'stock', 'keep', 'money', 'staff', 'messages'],
    premium: ['long_reports', 'report_files', 'customers', 'import'],
};

export default function Prices({ plans }) {
    const { t } = useTranslation();

    return <PublicPage title="public.prices_title" back="/about">
        <p>{t('public.prices_intro')}</p>
        {plans.map(plan => <Card key={plan.slug} data-plan={plan.slug}>
            <h2 className="flex items-baseline justify-between gap-2"><span className="text-2xl font-extrabold">{plan.name}</span><span className="text-2xl font-extrabold">{group(plan.price)} ETB</span></h2>
            {plan.slug === 'premium' && <p className="font-semibold">{t('public.everything_and')}</p>}
            <ul className="mt-2 space-y-1.5">{[...(LINES[plan.slug] ?? []).map(key => t('public.line_' + key)), t('public.line_limits', { people: plan.people, products: group(plan.products) })]
                .map(line => <li key={line} className="flex gap-2"><span aria-hidden="true" className="font-extrabold text-brand">✓</span><span>{line}</span></li>)}</ul>
        </Card>)}
        <h2 className="text-xl font-extrabold">{t('public.how_to_start')}</h2>
        <ol className="space-y-3">{[1, 2, 3, 4].map(step => <li key={step} className="flex gap-3"><span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-brand font-extrabold text-white">{step}</span>
            <span><span className="block font-bold">{t('public.step_' + step)}</span><span className="block text-muted">{t('public.step_' + step + '_text')}</span></span></li>)}</ol>
        <Link href="/apply" className={buttonClass + ' min-h-15 w-full text-xl'}>{t('public.try_free')}</Link>
    </PublicPage>;
}
