import { Link } from '@inertiajs/react';
import PublicPage from '../../Components/Public';
import { bigClass, buttonClass, Card, Icon, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

/** Only what the app really does. Longer lists would promise things a shop will not find. */
const LINES = ['sell', 'stock', 'keep', 'money', 'long_reports', 'report_files', 'customers', 'import', 'staff', 'messages'];

export default function Contact({ help }) {
    const { t } = useTranslation();

    return <PublicPage title="public.contact_title" back="/about" width="middle">
        <p className="-mt-2 mb-6 max-w-2xl text-lg text-muted lg:-mt-5 lg:mb-9">{t('public.contact_intro')}</p>
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-6">
            <section data-talk className="on-dark rounded-panel deep p-5 shadow-card sm:p-7">
                <h2 className="text-2xl font-bold">{t('public.talk')}</h2>
                <p className="mt-2 text-white/80">{t('public.talk_text')}</p>
                {help && <a data-call className={buttonClass + bigClass + ' mt-6 w-full bg-sun! text-ink!'} href={'tel:' + help}><Icon name="phone" size={20} />{t('buy.call_us', { phone: help })}</a>}
                <Link className={(help ? quietClass + ' mt-3' : buttonClass + ' mt-6 bg-sun! text-ink!') + bigClass + ' w-full'} href="/apply">{t('public.call_me_back')}</Link>
            </section>
            <Card className="sm:p-7"><h2 className="text-2xl font-bold">{t('public.you_get')}</h2>
                <ul className="mt-4 space-y-2.5">{LINES.map(key => <li key={key} className="flex gap-3"><Icon name="check" size={20} weight={2.6} className="mt-0.5 text-brand" /><span>{t('public.line_' + key)}</span></li>)}</ul>
            </Card>
        </div>
        <h2 className="mt-10 mb-5 text-2xl font-bold lg:mt-16 lg:text-3xl">{t('public.how_to_start')}</h2>
        <ol className="grid gap-x-6 gap-y-5 md:grid-cols-4">{[1, 2, 3, 4].map(step => <li key={step} className="flex gap-4 md:block md:border-t-2 md:border-forest md:pt-4"><span aria-hidden="true" className="num w-7 shrink-0 text-4xl leading-none text-brand">{step}</span>
            <span className="block md:mt-3"><span className="block font-semibold">{t('public.step_' + step)}</span><span className="block text-muted">{t('public.step_' + step + '_text')}</span></span></li>)}</ol>
    </PublicPage>;
}
