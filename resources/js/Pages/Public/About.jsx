import { Link } from '@inertiajs/react';
import PublicPage from '../../Components/Public';
import { buttonClass, Card, quietClass } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

function Points({ title, keys }) {
    const { t } = useTranslation();

    return <Card><h2 className="text-xl font-extrabold">{t(title)}</h2>
        <dl className="mt-2 space-y-3">{keys.map(key => <div key={key}><dt className="font-bold">{t('public.' + key)}</dt><dd className="text-muted">{t('public.' + key + '_text')}</dd></div>)}</dl>
    </Card>;
}

export default function About() {
    const { t } = useTranslation();

    return <PublicPage title="public.about_title">
        <section><h2 className="text-3xl font-extrabold tracking-tight">{t('public.slogan')}</h2><p className="mt-2 text-lg">{t('public.about_intro')}</p></section>
        <Points title="public.to_buy" keys={['see', 'call', 'pay']} />
        <Points title="public.have_shop" keys={['phone_sell', 'money', 'stock', 'staff', 'your_way']} />
        <Link href="/" className={quietClass + ' w-full'}>{t('public.want_buy')}</Link>
        <Link href="/prices" className={buttonClass + ' min-h-15 w-full text-xl'}>{t('public.try_free')}</Link>
        <Link href="/privacy" className="block text-center text-sm underline">{t('public.privacy_title')}</Link>
    </PublicPage>;
}
