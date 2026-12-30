import { useState } from 'react';
import { inputClass } from './ui';
import { useTranslation } from '../hooks/useTranslation';

/** A password box with a button to see what was typed. */
export default function PasswordField({ name, label, value, onChange, error, ...props }) {
    const { t } = useTranslation();
    const [shown, setShown] = useState(false);

    return <div><label htmlFor={name} className="mb-1 block font-semibold">{t(label)}</label>
        <div className="flex gap-2">
            <input id={name} name={name} type={shown ? 'text' : 'password'} value={value} onChange={event => onChange(event.target.value)} aria-invalid={!!error} className={inputClass} {...props} />
            <button type="button" aria-pressed={shown} className="min-h-12 shrink-0 rounded-[14px] bg-soft px-3 text-sm font-bold" onClick={() => setShown(!shown)}>{t(shown ? 'authui.hide' : 'authui.show')}</button>
        </div>
        {error && <p role="alert" className="mt-1 text-sm text-red-700">{t(error.startsWith('authui.') ? error : 'authui.invalid_input')}</p>}
    </div>;
}
