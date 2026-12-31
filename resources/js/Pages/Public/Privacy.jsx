import PublicPage from '../../Components/Public';
import { useTranslation } from '../../hooks/useTranslation';

export default function Privacy({ help }) {
    const { t } = useTranslation();

    return <PublicPage title="public.privacy_title" width="middle">
        <p className="max-w-2xl text-2xl leading-snug font-medium">{t('public.privacy_intro')}</p>
        <dl className="mt-8 divide-y divide-line border-y border-line">{['keep', 'photo', 'staff', 'apply', 'device'].map(part => <div key={part} className="gap-10 py-5 md:grid md:grid-cols-[16rem_1fr]">
            <dt className="text-lg font-bold">{t('public.privacy_' + part)}</dt><dd className="mt-1 max-w-prose text-muted md:mt-0">{t('public.privacy_' + part + '_text')}</dd>
        </div>)}</dl>
        {help && <p className="mt-6 text-lg">{t('public.privacy_ask')} <a className="font-semibold text-brand underline underline-offset-4" href={'tel:' + help}>{help}</a></p>}
    </PublicPage>;
}
