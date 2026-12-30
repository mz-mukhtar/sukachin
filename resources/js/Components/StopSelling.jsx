import { useForm } from '@inertiajs/react';
import { useRef } from 'react';
import { Errors } from './Catalog';
import { buttonClass, quietClass } from './ui';
import { useTranslation } from '../hooks/useTranslation';

/** One button that stops a product being sold, or brings it back. Past sales and reports are not touched. */
export default function StopSelling({ product }) {
    const { t } = useTranslation();
    const dialog = useRef(null);
    const form = useForm({});
    function submit(event) {
        event.preventDefault();
        form.transform(() => ({ lock_version: product.lock_version, archived: !product.archived }));
        form.post(product.lifecycle_url, { preserveScroll: true, onSuccess: () => dialog.current?.close() });
    }

    return <>
        <button type="button" data-lifecycle className={(product.archived ? buttonClass : quietClass + ' text-red-800') + ' min-h-14 w-full text-lg'} onClick={() => dialog.current.showModal()}>
            {t(product.archived ? 'product.sell_again' : 'product.stop')}</button>
        <dialog ref={dialog} aria-labelledby="stop-title" className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-stone-300 p-6 backdrop:bg-stone-900/40">
            <form onSubmit={submit} className="space-y-4">
                <h2 id="stop-title" className="text-xl font-extrabold wrap-anywhere">{t(product.archived ? 'product.sell_again' : 'product.stop')}: {product.name}</h2>
                <p>{t(product.archived ? 'product.sell_again_help' : 'product.stop_help')}</p>
                <Errors errors={form.errors} />
                <button disabled={form.processing} className={buttonClass + ' min-h-14 w-full'}>{t(form.processing ? 'authui.working' : product.archived ? 'product.sell_again' : 'product.stop_yes')}</button>
                <button type="button" className={quietClass + ' w-full'} onClick={() => dialog.current.close()}>{t('catalogui.cancel')}</button>
            </form>
        </dialog>
    </>;
}
