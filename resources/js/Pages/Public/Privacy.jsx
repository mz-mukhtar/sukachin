import PublicPage from '../../Components/Public';
import { Card } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

export default function Privacy({ help }) {
    const { t } = useTranslation();

    return <PublicPage title="public.privacy_title">
        <p className="text-lg">{t('public.privacy_intro')}</p>
        {['keep', 'photo', 'staff', 'apply', 'device'].map(part => <Card key={part}>
            <h2 className="text-lg font-extrabold">{t('public.privacy_' + part)}</h2><p>{t('public.privacy_' + part + '_text')}</p>
        </Card>)}
        {help && <p>{t('public.privacy_ask')} <a className="font-bold underline" href={'tel:' + help}>{help}</a></p>}
    </PublicPage>;
}
