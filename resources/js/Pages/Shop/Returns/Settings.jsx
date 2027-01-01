import { useState } from 'react';
import SettingsShell from '../../../Components/SettingsShell';
import { ActionForm } from '../../../Components/Retail';
import { Notice } from '../../../Components/ui';
import { useTranslation } from '../../../hooks/useTranslation';

export default function Settings({selected,staffUrl}) {
    const {t}=useTranslation();
    const [mode,setMode]=useState(selected.mode),[saved,setSaved]=useState(false);
    return <SettingsShell><div className="max-w-2xl"><h2 className="mb-3 text-lg font-bold">{t('retail.approval_settings')}</h2><ActionForm path="/shop/settings/returns" label="adminui.save" fixed={{mode}} after={()=>setSaved(true)}>
        <fieldset onChange={()=>setSaved(false)}><legend className="sr-only">{t('retail.approval_settings')}</legend><div className="divide-y divide-line">{['two','one'].map(m=><label key={m} className="flex min-h-14 items-center gap-3.5 py-2 font-medium"><input type="radio" name="mode" checked={mode===m} onChange={()=>setMode(m)}/>{t('retail.mode_'+m)}</label>)}</div></fieldset>
    </ActionForm>{saved && <Notice as="p" tone="good" role="status" className="mt-4">{t('retail.saved')}</Notice>}<p className="mt-4 text-muted">{t('staff.who_is_set_at')} <a className="font-semibold text-brand underline underline-offset-4" href={staffUrl}>{t('adminui.staff')}</a></p></div></SettingsShell>;
}
