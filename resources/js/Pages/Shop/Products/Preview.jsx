import { Link, useForm } from '@inertiajs/react';
import AccountLayout from '../../../Components/AccountLayout';
import ListingCard from '../../../Components/ListingCard';
import ListingStatus from '../../../Components/ListingStatus';
import { buttonClass, quietClass } from '../../../Components/Catalog';
import { useTranslation } from '../../../hooks/useTranslation';

export default function Preview({ product, listing }) {
    const { t } = useTranslation();
    const form = useForm({});
    function publish() {
        form.transform(() => ({ published: !listing.published, lock_version: listing.version }));
        form.patch(listing.action);
    }
    return <AccountLayout title="owner.preview" back={listing.details}>
        <div className="grid items-start gap-6 sm:grid-cols-[17rem_minmax(0,1fr)]">
            <article><ListingCard product={product} heading="h2" /></article>
            <div className="space-y-4">
                <ListingStatus listing={listing} />
                {!listing.action && !listing.archived && !listing.blocker && <p className="text-muted">{t('owner.publish_denied')}</p>}
                <div className="grid gap-2.5">
                    {listing.action && <button type="button" disabled={form.processing} onClick={publish} className={listing.published ? quietClass : buttonClass}>
                        {t(form.processing ? 'authui.working' : listing.published ? 'owner.unpublish' : 'owner.publish')}</button>}
                    <Link href={listing.details} className={quietClass}>{t('catalogui.product_details')}</Link>
                </div>
            </div>
        </div>
    </AccountLayout>;
}
