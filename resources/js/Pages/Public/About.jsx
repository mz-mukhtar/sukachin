import { Link } from '@inertiajs/react';
import PublicPage from '../../Components/Public';
import { bigClass, buttonClass, Card, Icon, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

function Points({ title, points, columns = '' }) {
    const { t } = useTranslation();

    return <Card className="sm:p-7"><h2 className="text-2xl font-bold">{t(title)}</h2>
        <dl className={'mt-5 grid gap-x-8 gap-y-5 ' + columns}>{points.map(([key, icon]) => <div key={key} className="flex gap-3.5"><span className="grid size-11 shrink-0 place-items-center rounded-tile bg-tint text-brand-dark"><Icon name={icon} /></span>
            <div><dt className="font-semibold">{t('public.' + key)}</dt><dd className="text-muted">{t('public.' + key + '_text')}</dd></div></div>)}</dl>
    </Card>;
}

export default function About() {
    const { t } = useTranslation();

    return <PublicPage title="public.about_title" width="middle">
        <section className="max-w-3xl"><h2 className="text-4xl leading-[1.04] font-bold sm:text-6xl">{t('public.slogan')}</h2><p className="mt-4 text-xl text-muted">{t('public.about_intro')}</p></section>
        <div className="mt-8 grid gap-4 lg:mt-12 lg:grid-cols-[1fr_1.7fr] lg:gap-6">
            <Points title="public.to_buy" points={[['see', 'search'], ['call', 'hold'], ['pay', 'store']]} />
            <Points title="public.have_shop" points={[['phone_sell', 'scan'], ['money', 'cash'], ['stock', 'layers'], ['staff', 'people'], ['your_way', 'globe']]} columns="sm:grid-cols-2" />
        </div>
        <div className="mt-6 grid gap-2.5 sm:flex sm:flex-row-reverse sm:justify-end lg:mt-8">
            <Link href="/contact" className={buttonClass + bigClass + ' sm:w-auto sm:px-7'}>{t('public.try_free')}</Link>
            <Link href="/" className={quietClass + bigClass + ' sm:w-auto sm:px-7'}>{t('public.want_buy')}</Link>
        </div>
    </PublicPage>;
}
