import { shown } from '../dates';
import { group } from '../format';
import { Panel } from './ui';
import { useTranslation } from '../hooks/useTranslation';

const price = minor => group((minor / 100).toFixed(2).replace(/\.00$/, ''));

/** What happened to one product, newest first. */
export default function ProductHistory({ history }) {
    const { t } = useTranslation();
    const name = row => row.what === 'corrected' ? t(row.reason === 'first_stock' ? 'retail.first_stock' : 'retail.reason_' + row.reason) : t('product.did_' + row.what);

    return <Panel title={t('product.happened')}>
        {!history.length && <p className="text-muted">{t('product.nothing_yet')}</p>}
        <ul data-history className="divide-y divide-line">{history.map((row, index) => <li key={index} className="flex items-start gap-3 py-2.5">
            <span className="min-w-0 flex-1 wrap-anywhere"><span className="block font-semibold">{name(row)}</span>
                <span className="block text-sm text-muted">{shown(row.time)}, {row.you ? t('product.you') : row.by}{row.what === 'price' && row.old_price_minor !== null && `. ${t('product.was', { price: price(row.old_price_minor) })}`}</span></span>
            <strong className="num shrink-0 text-xl whitespace-nowrap">{row.quantity ?? (row.what === 'price' || row.what === 'created' ? price(row.price_minor ?? 0) : '')}</strong>
        </li>)}</ul>
    </Panel>;
}
