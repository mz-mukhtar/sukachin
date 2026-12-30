import { useState } from 'react';
import AccountLayout from '../../../Components/AccountLayout';
import { ActionForm } from '../../../Components/Retail';
import { useTranslation } from '../../../hooks/useTranslation';

export default function Settings({selected,staffUrl}) {
    const {t}=useTranslation();
    const [mode,setMode]=useState(selected.mode),[saved,setSaved]=useState(false);
    return <AccountLayout title="retail.approval_settings"><ActionForm path="/shop/settings/returns" label="adminui.save" fixed={{mode}} after={()=>setSaved(true)}>
        <fieldset onChange={()=>setSaved(false)}><legend>{t('retail.approval_settings')}</legend>{['two','one'].map(m=><label key={m} className="flex min-h-12 items-center gap-2"><input type="radio" name="mode" checked={mode===m} onChange={()=>setMode(m)}/>{t('retail.mode_'+m)}</label>)}</fieldset>
    </ActionForm>{saved && <p role="status">{t('retail.saved')}</p>}<p className="mt-4">{t('staff.who_is_set_at')} <a className="underline" href={staffUrl}>{t('adminui.staff')}</a></p></AccountLayout>;
}
