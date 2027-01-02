import { Link, usePage } from '@inertiajs/react';
import { useTranslation } from '../hooks/useTranslation';
import { Icon, Notice, tabClass, trayClass } from './ui';

const icons = { stock: 'layers', receipts: 'file', receive: 'into', movements: 'swap', counts: 'clipboard' };

/** The parts of stock, as tabs over each of its screens. */
export function InventoryLinks({ links = {} }) {
    const { t } = useTranslation();
    const path = usePage().url.split('?')[0];

    return <nav aria-label={t('inventory.title')} className={trayClass + ' mb-5 flex-wrap'}>{Object.entries(links).filter(([, url]) => url).map(([name, url]) => {
        const on = path === new URL(url, location.origin).pathname;

        return <Link key={name} href={url} viewTransition={false} aria-current={on ? 'page' : undefined} className={tabClass(on) + ' grow basis-[30%] whitespace-nowrap sm:basis-0'}><Icon name={icons[name] ?? 'layers'} size={18} className="max-sm:hidden" />{t(`inventory.${name}`)}</Link>;
    })}</nav>;
}
export function InventoryErrors({ errors }) {
    const { t } = useTranslation();
    const fields = Object.entries(errors).filter(([key]) => key !== 'operation');

    return fields.length > 0 && <Notice tone="bad" role="alert" className="my-4">{fields.map(([key, value]) => <p key={key}>{key.startsWith('lines.') && <strong>{t('inventory.line')} {Number(key.split('.')[1]) + 1}: </strong>}{t(typeof value === 'string' && value.startsWith('inventory.') ? value : 'catalogui.invalid')}</p>)}</Notice>;
}
export function InventoryTable({ headings, children, className = '' }) {
    const { t } = useTranslation();

    return <div className={'table-wrap ' + className}><table className="table"><thead><tr>{headings.map(heading => <th scope="col" key={heading}>{t(heading)}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
export function LegacyNotice() {
    const { t } = useTranslation();

    return <Notice as="p" role="status" className="my-4">{t('inventory.legacy_pending')}</Notice>;
}

const tone = { posted: 'good', completed: 'good', reviewed: 'good', draft: 'wait', open: 'wait', submitted: 'info', cancelled: 'plain', replaced: 'plain', removed: 'plain' };
export const statusTone = status => tone[status] ?? 'plain';
