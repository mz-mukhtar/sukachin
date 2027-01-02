import { Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import SettingsShell from '../../Components/SettingsShell';
import Switch from '../../Components/Switch';
import { Card, Icon, linkClass, List, Row } from '../../Components/ui';
import { useTranslation } from '../../hooks/useTranslation';

const tools = [['cash', 'cash'], ['returns', 'undo'], ['counts', 'clipboard'], ['history', 'swap'], ['customers', 'person'], ['suppliers', 'truck']];

/** Parts of the shop that stay out of the way until the owner wants them. Each switch saves at once. */
export default function Tools({ canImport, unfinishedReturns }) {
    const { t } = useTranslation();
    const { tools: on } = usePage().props;
    const [saving, setSaving] = useState(null);
    const set = (tool, value) => router.patch('/shop/settings/tools', { tool, on: value }, { preserveScroll: true, onStart: () => setSaving(tool), onFinish: () => setSaving(null) });

    return <SettingsShell>
        <div className="max-w-2xl space-y-5">
            <Card flush className="px-4 py-2 sm:px-6">
                <p className="pt-3 pb-1 text-[0.9375rem] text-muted">{t('tools.help')}</p>
                <List>{tools.map(([tool, icon]) => <li key={tool} data-tool={tool} className="flex items-center gap-3 py-2">
                    <span className="shrink-0 text-muted"><Icon name={icon} size={22} weight={1.7} /></span>
                    <div className="min-w-0 flex-1">
                        <Switch label={<><span className="block">{t('tools.' + tool)}</span><span className="block text-sm font-normal text-muted">{t('tools.' + tool + '_help')}</span></>} name={tool} checked={on[tool]} disabled={saving !== null} onChange={value => set(tool, value)} />
                        {tool === 'returns' && unfinishedReturns > 0 && <Link data-unfinished className={linkClass + ' -mt-1'} href="/shop/returns">{t('tools.returns_waiting', { n: unfinishedReturns })}</Link>}
                    </div>
                </li>)}</List>
            </Card>
            {canImport && <Card flush className="px-4 sm:px-6">
                <Link href="/shop/catalog-imports" className="block" data-import><Row icon="into" title={t('tools.import')} detail={t('tools.import_help')} go /></Link>
            </Card>}
        </div>
    </SettingsShell>;
}
