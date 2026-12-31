import { Link } from '@inertiajs/react';
import PublicPage from '../../Components/Public';
import { bigClass, buttonClass, Card, Icon } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';
import { group } from '../../format';

/** Only what the app really does. Longer lists would promise things a shop will not find. */
const LINES = {
    basic: ['sell', 'stock', 'keep', 'money', 'staff', 'messages'],
    premium: ['long_reports', 'report_files', 'customers', 'import'],
};

export default function Prices({ plans }) {
    const { t } = useTranslation();

    return <PublicPage title="public.prices_title" back="/about" width="middle">
        <p className="-mt-2 mb-6 max-w-2xl text-lg text-muted lg:-mt-5 lg:mb-9">{t('public.prices_intro')}</p>
        <div className="grid items-start gap-4 md:grid-cols-2 lg:gap-6">{plans.map(plan => <Card key={plan.slug} flush data-plan={plan.slug} className="overflow-hidden">
            <div className="p-5 sm:p-7"><h2 className="text-2xl font-bold">{plan.name}</h2>
                <p className="mt-2 flex flex-wrap items-baseline gap-x-2"><span className="num text-6xl leading-none">{group(plan.price)} <span className="etb">ETB</span></span> <span className="text-muted">{t('home.month')}</span></p>
                {plan.slug === 'premium' && <p className="mt-5 font-semibold">{t('public.everything_and')}</p>}
                <ul className={'space-y-2.5 ' + (plan.slug === 'premium' ? 'mt-3' : 'mt-5')}>{[...(LINES[plan.slug] ?? []).map(key => t('public.line_' + key)), t('public.line_limits', { people: plan.people, products: group(plan.products) })]
                    .map(line => <li key={line} className="flex gap-3"><Icon name="check" size={20} weight={2.6} className="mt-0.5 text-brand" /><span>{line}</span></li>)}</ul></div>
        </Card>)}</div>
        <h2 className="mt-10 mb-5 text-2xl font-bold lg:mt-16 lg:text-3xl">{t('public.how_to_start')}</h2>
        <ol className="grid gap-x-6 gap-y-5 md:grid-cols-4">{[1, 2, 3, 4].map(step => <li key={step} className="flex gap-4 md:block md:border-t-2 md:border-forest md:pt-4"><span aria-hidden="true" className="num w-7 shrink-0 text-4xl leading-none text-brand">{step}</span>
            <span className="block md:mt-3"><span className="block font-semibold">{t('public.step_' + step)}</span><span className="block text-muted">{t('public.step_' + step + '_text')}</span></span></li>)}</ol>
        <Link href="/apply" className={buttonClass + bigClass + ' mt-8 sm:w-auto sm:px-9'}>{t('public.try_free')}</Link>
    </PublicPage>;
}
